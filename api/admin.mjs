import { handleAdminApi } from "../lib/admin-api.mjs";

export async function GET(request) {
  return handleAdminApi(request);
}

export async function POST(request) {
  return handleAdminApi(request);
}
