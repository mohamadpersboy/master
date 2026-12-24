import { NextResponse } from "next/server";

/**
 * Ask for APP_PASSWORD (HTTP Basic, any username) before serving anything.
 * The API can delete stored data, so a public address must not be open.
 * Without APP_PASSWORD, as in local development, nothing is checked.
 */
export function proxy(request) {
  const password = process.env.APP_PASSWORD;

  if (!password || readPassword(request.headers.get("authorization")) === password) {
    return NextResponse.next();
  }

  return new NextResponse("Password required.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="master", charset="UTF-8"' },
  });
}

function readPassword(header) {
  const [scheme, encoded] = (header ?? "").split(" ");

  if (scheme.toLowerCase() !== "basic" || !encoded) return null;

  const credentials = Buffer.from(encoded, "base64").toString("utf8");
  const separator = credentials.indexOf(":");

  return separator === -1 ? null : credentials.slice(separator + 1);
}
