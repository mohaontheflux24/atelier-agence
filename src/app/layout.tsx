import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { FeedbackProvider } from "@/components/ui/feedback";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Atelier — Studio", template: "%s · Atelier" },
  description: "Outil interne de production et de gestion de l'agence",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem('theme')==='dark')document.documentElement.dataset.theme='dark'}catch(e){}` }} />
      </head>
      <body className="font-sans text-[14px]">
        <FeedbackProvider>{children}</FeedbackProvider>
      </body>
    </html>
  );
}
