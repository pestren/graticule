import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { SiteFooter } from "@/components/site/Footer";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Graticule — find your next map", template: "%s · Graticule" },
  description: "Find, save and share geospatial maps of every kind.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <ClerkProvider
      signInUrl="/sign-in"
      signUpUrl="/join"
      appearance={{
        variables: {
          colorPrimary: "#1a1a18",
          colorForeground: "#1a1a18",
          colorBackground: "#ffffff",
          borderRadius: "14px",
          fontFamily: "var(--font-inter)",
        },
      }}
    >
      <html lang="en" className={`${inter.variable} ${jetbrains.variable} h-full antialiased`}>
        <body className="flex min-h-full flex-col">
          {children}
          <SiteFooter />
        </body>
      </html>
    </ClerkProvider>
  );
}
