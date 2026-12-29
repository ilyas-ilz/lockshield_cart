"use client";
import "./globals.css";
import PageError from "./error";
export default function GlobalError(p: { error: Error; reset: () => void }) { return <html lang="en-AE"><body><PageError {...p} /></body></html>; }
