import { Query } from "node-appwrite";
import { databases, DB_ID, USERS_COL_ID } from "./appwrite.js";

export async function findUserByEmail(email) {
  const res = await databases.listDocuments(DB_ID, USERS_COL_ID, [
    Query.equal("email", [String(email).toLowerCase()]),
  ]);
  return res.total > 0 ? res.documents[0] : null;
}

export async function setTotpTempSecret(email, base32) {
  const user = await findUserByEmail(email);
  if (!user) throw new Error("User not found");
  return databases.updateDocument(DB_ID, USERS_COL_ID, user.$id, {
    totpTempSecretEnc: base32,
  });
}

export async function promoteTotpSecret(email) {
  const user = await findUserByEmail(email);
  if (!user) throw new Error("User not found");
  if (!user.totpTempSecretEnc) throw new Error("No setup in progress");
  return databases.updateDocument(DB_ID, USERS_COL_ID, user.$id, {
    totpSecretEnc: user.totpTempSecretEnc,
    totpTempSecretEnc: null,
    totpEnabled: true,
  });
}

export async function disableTotp(email) {
  const user = await findUserByEmail(email);
  if (!user) throw new Error("User not found");
  return databases.updateDocument(DB_ID, USERS_COL_ID, user.$id, {
    totpEnabled: false,
    totpSecretEnc: null,
  });
}
