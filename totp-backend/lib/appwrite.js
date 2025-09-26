import { Client, Databases } from "node-appwrite";

export const client = new Client()
  .setEndpoint(process.env.APPWRITE_ENDPOINT)
  .setProject(process.env.APPWRITE_PROJECT)
  .setKey(process.env.APPWRITE_API_KEY); // server-side only

export const databases = new Databases(client);
export const DB_ID = process.env.APPWRITE_DATABASE_ID;
export const USERS_COL_ID = process.env.APPWRITE_COLLECTION_ID;
