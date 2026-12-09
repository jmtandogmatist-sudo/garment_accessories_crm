import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/website", "/website/", "/brand/"],
        disallow: [
          "/login",
          "/confirm/",
          "/api/",
          "/publish",
          "/orders",
          "/inquiries",
          "/products",
          "/customers",
          "/suppliers",
          "/purchases",
          "/inventory",
          "/experiments",
          "/issues",
          "/finance",
          "/analytics",
          "/audit",
          "/users",
          "/account",
          "/reminders",
          "/tasks",
          "/settings",
          "/test-items",
        ],
      },
    ],
    sitemap: "/sitemap.xml",
  };
}
