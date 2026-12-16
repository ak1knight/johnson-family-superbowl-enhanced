import React from "react";
import type { Metadata } from "next";
import { Barlow_Condensed, Caveat, DM_Sans } from "next/font/google";
import "./globals.css";
import Head from "next/head";
import Nav from "./components/nav";
import { ThemeProvider } from "../contexts/ThemeContext";

const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"] });
const caveat = Caveat({ variable: "--font-caveat", subsets: ["latin"], weight: "700" });
const barlow = Barlow_Condensed({ variable: "--font-barlow", subsets: ["latin"], weight: "700" });

export const metadata: Metadata = {
  title: "Johnson Family Super Bowl Pool",
  description: "Annual Johnson family Super Bowl betting pool with quarter scoring, prop bets, and leaderboard tracking",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <Head>
          <title>{'Home'}</title>
          <link rel="icon" href="/favicon.ico" />
      </Head>
        
      <body
        className={`${dmSans.variable} ${caveat.variable} ${barlow.variable} antialiased min-h-screen`}
      >
        <ThemeProvider>
          <Nav />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
