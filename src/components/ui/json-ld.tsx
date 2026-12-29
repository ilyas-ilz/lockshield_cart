import { JsonText } from "@/server/seo";
export const JsonLd = ({ data }: { data: unknown }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JsonText(data) }} />;
