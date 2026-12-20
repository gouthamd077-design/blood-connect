import { isFirebaseAdminConfigured } from "../env";

let adminAppPromise: Promise<import("firebase-admin/app").App | null> | null =
  null;

export async function getFirebaseAdminApp(): Promise<
  import("firebase-admin/app").App | null
> {
  if (!isFirebaseAdminConfigured()) return null;
  if (!adminAppPromise) {
    adminAppPromise = (async () => {
      const { initializeApp, getApps, cert } = await import(
        "firebase-admin/app"
      );
      if (getApps().length > 0) return getApps()[0]!;
      const privateKey = process.env.FIREBASE_PRIVATE_KEY!.replace(
        /\\n/g,
        "\n"
      );
      return initializeApp({
        credential: cert({
          projectId: process.env.FIREBASE_PROJECT_ID!,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
          privateKey,
        }),
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
      });
    })();
  }
  return adminAppPromise;
}

export async function getAdminAuth() {
  const app = await getFirebaseAdminApp();
  if (!app) return null;
  const { getAuth } = await import("firebase-admin/auth");
  return getAuth(app);
}

export async function getAdminDb() {
  const app = await getFirebaseAdminApp();
  if (!app) return null;
  const { getFirestore } = await import("firebase-admin/firestore");
  return getFirestore(app);
}

export async function getAdminStorage() {
  const app = await getFirebaseAdminApp();
  if (!app) return null;
  const { getStorage } = await import("firebase-admin/storage");
  return getStorage(app);
}

export async function getAdminMessaging() {
  const app = await getFirebaseAdminApp();
  if (!app) return null;
  const { getMessaging } = await import("firebase-admin/messaging");
  return getMessaging(app);
}
