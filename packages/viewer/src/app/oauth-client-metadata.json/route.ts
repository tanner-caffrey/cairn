import { NextResponse } from "next/server";

const getBaseUrl = () => {
  if (process.env.NEXT_PUBLIC_BASE_URL) {
    return process.env.NEXT_PUBLIC_BASE_URL;
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  return "http://localhost:3000";
};

export async function GET() {
  const baseUrl = getBaseUrl();

  return NextResponse.json({
    client_id: `${baseUrl}/oauth-client-metadata.json`,
    client_name: "Cairn",
    client_uri: baseUrl,
    redirect_uris: [`${baseUrl}/api/auth/callback`],
    scope: "atproto transition:generic",
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    application_type: "web",
    token_endpoint_auth_method: "none",
    dpop_bound_access_tokens: true,
  });
}
