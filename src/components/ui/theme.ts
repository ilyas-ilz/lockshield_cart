import type { Theme } from "@/core/sections";
export const BG: Record<Theme, string> = { red: "bg-red text-white", amber: "bg-amber", peach: "bg-peach", sky: "bg-sky", mint: "bg-mint", sand: "bg-sand", lilac: "bg-lilac", grey: "bg-grey", white: "bg-soft" };
/** The same colours, from the computer size up only. */
export const LG: Record<Theme, string> = { red: "lg:bg-red lg:text-white", amber: "lg:bg-amber", peach: "lg:bg-peach", sky: "lg:bg-sky", mint: "lg:bg-mint", sand: "lg:bg-sand", lilac: "lg:bg-lilac", grey: "lg:bg-grey", white: "lg:bg-soft" };
