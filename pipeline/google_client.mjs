import fs from 'node:fs';
import path from 'node:path';
import { google } from 'googleapis';

export class VoiceoverLookupError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'VoiceoverLookupError';
    this.code = code; // 'FILE_NOT_FOUND' | 'DUPLICATE_FILE'
  }
}

function escapeDriveQueryString(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function colIndexToLetter(idx0) {
  let n = idx0 + 1;
  let col = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    col = String.fromCharCode(65 + rem) + col;
    n = Math.floor((n - 1) / 26);
  }
  return col;
}

export function createGoogleClients(config) {
  if (!fs.existsSync(config.credentialsPath)) {
    throw new Error(`Missing Google Service Account key at ${config.credentialsPath}`);
  }

  const auth = new google.auth.GoogleAuth({
    keyFile: config.credentialsPath,
    scopes: [
      'https://www.googleapis.com/auth/spreadsheets',
      'https://www.googleapis.com/auth/drive'
    ]
  });

  const sheets = google.sheets({ version: 'v4', auth });
  const drive = google.drive({ version: 'v3', auth });

  let cachedHeaders = null;

  async function readSheetAllRows() {
    const range = `'${config.sheetTabName}'!A:Z`;
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: config.spreadsheetId,
      range
    });
    const rows = res.data.values || [];
    if (rows.length === 0) {
      throw new Error(`Sheet tab "${config.sheetTabName}" is empty (missing header row).`);
    }
    const headers = rows[0].map((h) => String(h || '').trim().toLowerCase());
    cachedHeaders = headers;
    return { headers, dataRows: rows.slice(1) };
  }

  async function getNextPendingRow() {
    const { headers, dataRows } = await readSheetAllRows();
    const idxMap = Object.fromEntries(headers.map((h, i) => [h, i]));
    const required = ['id', 'topic', 'style', 'script', 'voiceover_file', 'music_mood', 'status', 'output_file', 'error'];
    for (const col of required) {
      if (!(col in idxMap)) {
        throw new Error(`Missing required column "${col}" in sheet tab "${config.sheetTabName}". Found: ${headers.join(', ')}`);
      }
    }

    for (let r = 0; r < dataRows.length; r++) {
      const row = dataRows[r] || [];
      const getVal = (name) => String(row[idxMap[name]] ?? '').trim();
      const id = getVal('id');
      const topic = getVal('topic');
      const status = getVal('status').toUpperCase();
      if (!id || !topic) continue;
      if (status === '' || status === 'PENDING') {
        return {
          rowNumber: r + 2, // 1-indexed sheet row; row 1 is header
          id,
          topic,
          style: getVal('style'),
          script: getVal('script'),
          voiceover_file: getVal('voiceover_file'),
          music_mood: getVal('music_mood'),
          status
        };
      }
    }
    return null;
  }

  async function updateRow(rowNumber, updates) {
    if (!cachedHeaders) {
      await readSheetAllRows();
    }
    const data = [];
    for (const [colName, value] of Object.entries(updates)) {
      const idx = cachedHeaders.indexOf(colName.toLowerCase());
      if (idx < 0) continue;
      const colLetter = colIndexToLetter(idx);
      data.push({
        range: `'${config.sheetTabName}'!${colLetter}${rowNumber}`,
        values: [[value == null ? '' : String(value)]]
      });
    }
    if (data.length === 0) return;

    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: config.spreadsheetId,
      requestBody: {
        valueInputOption: 'USER_ENTERED',
        data
      }
    });
  }

  async function findAndDownloadVoiceover(filename, destPath) {
    const cleanName = String(filename || '').trim();
    if (!cleanName) {
      throw new VoiceoverLookupError('FILE_NOT_FOUND', 'Empty voiceover_file column value.');
    }

    const q = `'${escapeDriveQueryString(config.driveVoiceoversFolderId)}' in parents and name = '${escapeDriveQueryString(cleanName)}' and trashed = false`;
    const listRes = await drive.files.list({
      q,
      fields: 'files(id, name, mimeType, size)',
      pageSize: 10,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true
    });

    const files = listRes.data.files || [];
    if (files.length === 0) {
      throw new VoiceoverLookupError(
        'FILE_NOT_FOUND',
        `Voiceover "${cleanName}" not found in folder ${config.driveVoiceoversFolderId}`
      );
    }
    if (files.length > 1) {
      throw new VoiceoverLookupError(
        'DUPLICATE_FILE',
        `Duplicate files named "${cleanName}" (${files.length}) in folder ${config.driveVoiceoversFolderId}`
      );
    }

    const file = files[0];
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const tmpPath = `${destPath}.tmp`;

    const res = await drive.files.get(
      { fileId: file.id, alt: 'media', supportsAllDrives: true },
      { responseType: 'stream' }
    );

    await new Promise((resolve, reject) => {
      const ws = fs.createWriteStream(tmpPath);
      res.data.on('error', reject);
      ws.on('error', reject);
      ws.on('finish', resolve);
      res.data.pipe(ws);
    });

    fs.renameSync(tmpPath, destPath);
    return {
      fileId: file.id,
      name: file.name,
      localPath: destPath,
      sizeBytes: fs.statSync(destPath).size
    };
  }

  async function uploadOrReplaceOutput(localFilePath, targetName) {
    if (!fs.existsSync(localFilePath)) {
      throw new Error(`Cannot upload missing output video: ${localFilePath}`);
    }

    const q = `'${escapeDriveQueryString(config.driveOutputFolderId)}' in parents and name = '${escapeDriveQueryString(targetName)}' and trashed = false`;
    const listRes = await drive.files.list({
      q,
      fields: 'files(id, name)',
      pageSize: 10,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true
    });
    const existing = listRes.data.files || [];

    const media = {
      mimeType: 'video/mp4',
      body: fs.createReadStream(localFilePath)
    };

    let resultFile;
    if (existing.length > 0) {
      // Replace the first matching file in-place cleanly
      const primary = existing[0];
      const upd = await drive.files.update({
        fileId: primary.id,
        media,
        fields: 'id, name, webViewLink, size',
        supportsAllDrives: true
      });
      resultFile = upd.data;

      // Trash any extra older duplicates so the folder only ever contains one copy
      for (let i = 1; i < existing.length; i++) {
        await drive.files.update({
          fileId: existing[i].id,
          requestBody: { trashed: true },
          supportsAllDrives: true
        });
      }
    } else {
      const created = await drive.files.create({
        requestBody: {
          name: targetName,
          parents: [config.driveOutputFolderId]
        },
        media,
        fields: 'id, name, webViewLink, size',
        supportsAllDrives: true
      });
      resultFile = created.data;
    }

    return resultFile;
  }

  return {
    getNextPendingRow,
    updateRow,
    findAndDownloadVoiceover,
    uploadOrReplaceOutput
  };
}
