import type { Config, Context } from "@netlify/edge-functions";

const BLOCKED_LEGACY_PATTERN =
  /(?:^|\/)(?:wp-admin|wp-content|wp-includes|wp-json|wp-login|wp-config|wp-cron|wp-signup|wp-trackback|xmlrpc|phpmyadmin|pma|adminer|cgi-bin|cpanel|webmail|vendor\/phpunit)(?:\/|$|\.)|\.(?:php[0-9]?|phtml|phar|asp|aspx|jsp|cgi|env|sql|bak|ini)$/i;

export default async (req: Request, _context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname;

  if (
    BLOCKED_LEGACY_PATTERN.test(path) ||
    url.searchParams.has("rest_route") ||
    url.searchParams.has("author")
  ) {
    return new Response(
      JSON.stringify({
        error: "Forbidden",
        message:
          "PHP, WordPress, and legacy server-side scripts are disabled. Jenteck runs on a hardened static and serverless edge architecture.",
      }),
      {
        status: 410,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
          "X-Content-Type-Options": "nosniff",
          "X-Frame-Options": "DENY",
          "Referrer-Policy": "strict-origin-when-cross-origin",
        },
      },
    );
  }

  return;
};

export const config: Config = {
  path: [
    "/*.php",
    "/*.phtml",
    "/*.phar",
    "/wp-admin/*",
    "/wp-admin",
    "/wp-content/*",
    "/wp-includes/*",
    "/wp-json/*",
    "/wp-json",
    "/wp-*",
    "/xmlrpc.php",
    "/phpmyadmin/*",
    "/phpmyadmin",
    "/cpanel/*",
    "/cpanel",
    "/cgi-bin/*",
    "/.env",
  ],
};
