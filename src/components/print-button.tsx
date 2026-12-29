"use client";
import { Printer } from "lucide-react";
export const PrintButton = () => <button type="button" onClick={() => print()} className="btn btn-red"><Printer size={18} aria-hidden />Print or save as PDF</button>;
