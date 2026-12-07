import { getApp, getApps, initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

export const SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets.readonly",
];

export const isFileProtocol = (): boolean =>
  typeof window !== "undefined" && window.location.protocol === "file:";

const getFirebaseAuth = () => {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  return getAuth(app);
};

const createGoogleProvider = () => {
  const provider = new GoogleAuthProvider();
  SCOPES.forEach((scope) => provider.addScope(scope));
  return provider;
};

let isSigningIn = false;
// Access token disimpan hanya di memori (tidak di localStorage/sessionStorage).
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  if (isFileProtocol()) {
    cachedAccessToken = null;
    onAuthFailure?.();
    return () => {};
  }
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  if (isFileProtocol()) {
    throw new Error(
      "Login Google Sheet tidak tersedia saat dibuka langsung sebagai file offline. Gunakan versi web online untuk impor dari Google Sheet."
    );
  }
  try {
    isSigningIn = true;
    const auth = getFirebaseAuth();
    const provider = createGoogleProvider();
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("Token akses Google tidak diterima. Silakan coba masuk lagi.");
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => cachedAccessToken;

export const clearAccessToken = () => {
  cachedAccessToken = null;
};

export const logoutGoogle = async () => {
  if (!isFileProtocol()) {
    await getFirebaseAuth().signOut();
  }
  cachedAccessToken = null;
};

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  sheetTitles: string[];
}

export class SheetsAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SheetsAuthError";
  }
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMetadata> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=properties.title,sheets.properties.title`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (response.status === 401) {
    cachedAccessToken = null;
    throw new SheetsAuthError("Sesi Google berakhir. Silakan masuk kembali dengan Google.");
  }
  if (response.status === 403) {
    throw new Error(
      "Akses ke Google Sheet ditolak. Pastikan akun Google Anda memiliki izin melihat file tersebut."
    );
  }
  if (response.status === 404) {
    throw new Error(
      "Google Sheet tidak ditemukan. Periksa kembali link atau ID spreadsheet."
    );
  }
  if (!response.ok) {
    throw new Error(`Gagal membuka Google Sheet (kode ${response.status}).`);
  }

  const data = (await response.json()) as {
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  };

  const sheetTitles = (data.sheets || [])
    .map((sheet) => sheet.properties?.title || "")
    .filter(Boolean);

  return {
    spreadsheetId,
    title: data.properties?.title || "Google Sheet",
    sheetTitles,
  };
}

export async function fetchSheetValues(
  spreadsheetId: string,
  sheetTitle: string,
  accessToken: string
): Promise<string[][]> {
  const escapedTitle = sheetTitle.replace(/'/g, "''");
  const range = encodeURIComponent(`'${escapedTitle}'!A1:Z1000`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${range}`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (response.status === 401) {
    cachedAccessToken = null;
    throw new SheetsAuthError("Sesi Google berakhir. Silakan masuk kembali dengan Google.");
  }
  if (!response.ok) {
    throw new Error(`Gagal membaca isi sheet "${sheetTitle}" (kode ${response.status}).`);
  }

  const data = (await response.json()) as { values?: string[][] };
  return Array.isArray(data.values)
    ? data.values.map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? "")) : []))
    : [];
}

export function parseSheetPrice(rawValue: string): number | null {
  const text = String(rawValue || "").trim();
  if (!text || text === "-") return 0;
  // Strip currency prefix/spaces
  let cleaned = text.replace(/rp\.?/gi, "").replace(/\s+/g, "");
  // Handle Indonesian/US formatted numbers like "15.000", "15,000", "15000", "15.000,00", "15,000.00"
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/,/g, "");
  } else if (/^\d+[.,]\d{1,2}$/.test(cleaned)) {
    cleaned = cleaned.replace(",", ".");
  } else {
    cleaned = cleaned.replace(/[^\d]/g, "");
  }
  if (!cleaned) return null;
  const num = Math.round(Number(cleaned));
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}
