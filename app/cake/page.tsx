import type { Metadata } from "next";
import CakeStory from "@/components/CakeStory";

export const metadata: Metadata = {
  title: "The cake · Samuel's World",
  description: "Chizu, a birthday cake, and why every conversation with her is worth it.",
};

export default function CakePage() {
  return <CakeStory />;
}
