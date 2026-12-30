import { NextRequest, NextResponse } from 'next/server';
import zlib from 'zlib';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';

const MONTH_MAP: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12'
};

function decodePdfLiteralStrings(raw: string): string {
  const parts: string[] = [];
  const regex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(raw)) !== null) {
    const cleaned = m[1]
      .replace(/\\n/g, ' ')
      .replace(/\\r/g, ' ')
      .replace(/\\t/g, ' ')
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/\\\\/g, '\\');
    if (/[A-Za-z0-9]/.test(cleaned)) parts.push(cleaned);
  }
  return parts.join(' ');
}

function extractTextFromPdfBuffer(buffer: Buffer): string {
  const latin = buffer.toString('latin1');
  const chunks: string[] = [];

  // 1. Decompress FlateDecode PDF content streams using built-in zlib
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  let count = 0;
  while ((match = streamRegex.exec(latin)) !== null && count < 40) {
    count++;
    const rawSlice = match[1];
    const startByte = match.index + match[0].indexOf(rawSlice);
    const streamBuf = buffer.subarray(startByte, startByte + rawSlice.length);
    try {
      const inflated = zlib.inflateSync(streamBuf).toString('latin1');
      const txt = decodePdfLiteralStrings(inflated);
      if (txt) chunks.push(txt);
    } catch {
      // Not zlib-compressed — try direct text extraction
      const txt = decodePdfLiteralStrings(rawSlice);
      if (txt) chunks.push(txt);
    }
  }

  // 2. Fallback scan of raw PDF body for uncompressed strings
  if (chunks.join(' ').trim().length < 20) {
    const fallback = latin.replace(/[^\x20-\x7E\r\n]/g, ' ').replace(/\s+/g, ' ');
    chunks.push(fallback);
  }

  return chunks.join('\n').replace(/\s+/g, ' ').trim();
}

function parseMonthKey(text: string): string | undefined {
  // Match "Oct 2026", "October 2026", "10/2026", "2026-10"
  const isoMatch = text.match(/\b(20\d{2})[-/](0[1-9]|1[0-2])\b/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}`;

  const namedMatch = text.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s*[-/,']?\s*(20\d{2})\b/i);
  if (namedMatch) {
    const mm = MONTH_MAP[namedMatch[1].toLowerCase()];
    if (mm) return `${namedMatch[2]}-${mm}`;
  }

  const slashMatch = text.match(/(?:bill(?:ing)?\s*(?:month|period)[^0-9]{0,15})(0[1-9]|1[0-2])[-/](20\d{2})/i);
  if (slashMatch) return `${slashMatch[2]}-${slashMatch[1]}`;

  return undefined;
}

function parseDueDate(text: string): string | undefined {
  // DD/MM/YYYY or DD-MM-YYYY after due/pay by
  const m1 = text.match(/(?:due\s*date|pay\s*by|last\s*date)[^0-9]{0,20}(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})/i);
  if (m1) {
    return `${m1[3]}-${m1[2].padStart(2, '0')}-${m1[1].padStart(2, '0')}`;
  }
  // YYYY-MM-DD after due/pay by
  const m2 = text.match(/(?:due\s*date|pay\s*by|last\s*date)[^0-9]{0,20}(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})/i);
  if (m2) {
    return `${m2[1]}-${m2[2].padStart(2, '0')}-${m2[3].padStart(2, '0')}`;
  }
  // "20 Oct 2026"
  const m3 = text.match(/(?:due\s*date|pay\s*by|last\s*date)[^0-9A-Za-z]{0,20}(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s*,?\s*(20\d{2})/i);
  if (m3) {
    const mm = MONTH_MAP[m3[2].toLowerCase()];
    if (mm) return `${m3[3]}-${mm}-${m3[1].padStart(2, '0')}`;
  }
  return undefined;
}

function parseNumberAfterLabel(text: string, patterns: RegExp[]): number | undefined {
  for (const pat of patterns) {
    const m = text.match(pat);
    if (m && m[1]) {
      const cleaned = m[1].replace(/,/g, '');
      const num = Number(cleaned);
      if (Number.isFinite(num) && num >= 0) return num;
    }
  }
  return undefined;
}

function parseBillText(text: string, fileName: string) {
  const combined = `${fileName} ${text}`;
  const extracted: Record<string, any> = {};
  const detectedFields: string[] = [];

  // 1. Discom Provider
  if (/bescom|bangalore\s*electricity/i.test(combined)) {
    extracted.discom = 'BESCOM Bangalore';
    detectedFields.push('Discom');
  } else if (/kseb|kerala\s*state\s*electricity/i.test(combined)) {
    extracted.discom = 'KSEB Kerala';
    detectedFields.push('Discom');
  } else if (/tangedco|tneb|tamil\s*nadu/i.test(combined)) {
    extracted.discom = 'TANGEDCO Chennai';
    detectedFields.push('Discom');
  } else if (/bses|tata\s*power\s*ddl|delhi/i.test(combined)) {
    extracted.discom = 'BSES Delhi';
    detectedFields.push('Discom');
  } else if (/msedcl|mahavitaran|maharashtra|adani\s*electricity/i.test(combined)) {
    extracted.discom = 'MSEDCL Mumbai';
    detectedFields.push('Discom');
  }

  // 2. Billing Month Key (YYYY-MM)
  const billingMonthKey = parseMonthKey(text) || parseMonthKey(fileName);
  if (billingMonthKey) {
    extracted.billingMonthKey = billingMonthKey;
    detectedFields.push('Billing Month');
  }

  // 3. Meter / Consumer / RR Number
  const meterMatch = text.match(/(?:meter\s*(?:no|number|#)|rr\s*no|consumer\s*(?:no|id)|ca\s*no)[:\s.#-]*([A-Z0-9-]{4,22})/i);
  if (meterMatch && /[0-9]/.test(meterMatch[1])) {
    extracted.meterNumber = meterMatch[1].trim();
    detectedFields.push('Meter Number');
  }

  // 4. Previous Reading
  const prevReading = parseNumberAfterLabel(text, [
    /(?:previous|prev\.?|opening|old|last\s*month)\s*(?:meter\s*)?(?:reading|unit[s]?)[^\d]{0,16}(\d[\d,]*(?:\.\d+)?)/i,
    /\bFR\s*[:\s]*(\d[\d,]*(?:\.\d+)?)/i
  ]);
  if (prevReading !== undefined) {
    extracted.previousReading = prevReading;
    detectedFields.push('Previous Reading');
  }

  // 5. Current Reading
  const currReading = parseNumberAfterLabel(text, [
    /(?:current|present|closing|new|latest)\s*(?:meter\s*)?(?:reading|unit[s]?)[^\d]{0,16}(\d[\d,]*(?:\.\d+)?)/i
  ]);
  if (currReading !== undefined) {
    extracted.currentReading = currReading;
    detectedFields.push('Current Reading');
  }

  // 6. Rate / Unit
  const rate = parseNumberAfterLabel(text, [
    /(?:rate\s*(?:\/|per)\s*unit|tariff\s*rate|energy\s*rate|unit\s*rate)[^\d]{0,15}(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d{1,2})?)/i
  ]);
  if (rate !== undefined && rate > 0 && rate < 100) {
    extracted.ratePerUnit = rate;
    detectedFields.push('Rate / Unit');
  }

  // 7. Fixed Charges
  const fixed = parseNumberAfterLabel(text, [
    /(?:fixed\s*charge[s]?|standing\s*charge[s]?|meter\s*rent|demand\s*charge[s]?)[^\d]{0,18}(?:rs\.?|inr|₹)?\s*(\d[\d,]*(?:\.\d{1,2})?)/i
  ]);
  if (fixed !== undefined && fixed < 100000) {
    extracted.fixedCharges = fixed;
    detectedFields.push('Fixed Charges');
  }

  // 8. Due Date
  const dueDate = parseDueDate(text);
  if (dueDate) {
    extracted.dueDate = dueDate;
    detectedFields.push('Due Date');
  }

  // 9. Total Amount (informational only for cross-check)
  const totalBillAmount = parseNumberAfterLabel(text, [
    /(?:net\s*(?:amount\s*)?payable|total\s*(?:amount\s*)?(?:due|payable)|bill\s*amount)[^\d]{0,20}(?:rs\.?|inr|₹)?\s*(\d[\d,]*(?:\.\d{1,2})?)/i
  ]);
  if (totalBillAmount !== undefined && totalBillAmount > 0) {
    extracted.totalBillAmount = totalBillAmount;
  }

  return { extracted, detectedFields };
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to parse electricity bills.' },
        { status: 401 }
      );
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    if (!file) {
      return NextResponse.json({ success: false, error: 'No bill file provided.' }, { status: 400 });
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ success: false, error: 'File exceeds 10 MB limit.' }, { status: 413 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const lowerName = file.name.toLowerCase();
    const mimeType = file.type || (lowerName.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');

    let extractedText = '';
    if (mimeType === 'application/pdf' || lowerName.endsWith('.pdf')) {
      extractedText = extractTextFromPdfBuffer(buffer);
    } else if (mimeType.startsWith('text/') || lowerName.endsWith('.txt') || lowerName.endsWith('.csv')) {
      extractedText = buffer.toString('utf8');
    }

    const { extracted, detectedFields } = parseBillText(extractedText, file.name);

    // Return compact base64 Data URL for real file preview/download (capped at 4 MB raw file)
    let fileDataUrl: string | undefined;
    if (file.size <= 4 * 1024 * 1024) {
      fileDataUrl = `data:${mimeType};base64,${buffer.toString('base64')}`;
    }

    const isImageOrScanned = mimeType.startsWith('image/') || extractedText.trim().length < 15;
    const message = detectedFields.length > 0
      ? `Auto-extracted ${detectedFields.join(', ')} from ${file.name}. Please verify before saving.`
      : (isImageOrScanned
          ? `${file.name} attached. Scanned/image bills have no embedded text — previous reading is auto-fetched from your last saved bill; please enter current reading.`
          : `${file.name} attached. No standard reading labels detected — please enter/verify readings below.`);

    return NextResponse.json({
      success: true,
      fileName: file.name,
      fileSize: `${(file.size / 1024).toFixed(1)} KB`,
      mimeType,
      fileDataUrl,
      extracted,
      detectedFields,
      message
    });
  } catch (error) {
    console.error('[API POST /api/bills/parse] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to read uploaded bill file.' }, { status: 500 });
  }
}
