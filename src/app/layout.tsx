import React from "react";
import type { Metadata } from "next";
import { DM_Sans, Londrina_Solid, Shantell_Sans } from "next/font/google";
import "./globals.css";
import Head from "next/head";
import Nav from "./components/nav";
import { ThemeProvider } from "../contexts/ThemeContext";

const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"] });
const shantell = Shantell_Sans({ variable: "--font-shantell", subsets: ["latin", "latin-ext"] });
const londrina = Londrina_Solid({ variable: "--font-londrina", subsets: ["latin"], weight: "900" });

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
        className={`${dmSans.variable} ${shantell.variable} ${londrina.variable} antialiased min-h-screen`}
      >
        <ThemeProvider>
          <Nav />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
