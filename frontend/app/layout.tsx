import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Literata, Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

const ui = Schibsted_Grotesk({
  subsets: ["latin"],
  variable: "--font-schibsted",
  display: "swap",
});

const read = Literata({
  subsets: ["latin"],
  variable: "--font-literata",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Chat with your documents",
  description: "Upload a document and get a summary that links every point back to its source.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${read.variable}`}>
      <body className="bg-paper font-ui text-ink antialiased">
        <ClerkProvider>{children}</ClerkProvider>
      </body>
    </html>
  );
}
