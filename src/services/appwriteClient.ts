import { Account, Client, Databases, Storage } from "appwrite";

const appwriteClient = new Client();

appwriteClient
  .setEndpoint(import.meta.env.VITE_APPWRITE_ENDPOINT)
  .setProject(import.meta.env.VITE_APPWRITE_PROJECT);

const account = new Account(appwriteClient);
const storage = new Storage(appwriteClient);
const database = new Databases(appwriteClient);

export { account, appwriteClient, database, storage };
