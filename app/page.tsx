import Opening from "@/components/Opening";
import Note from "@/components/Note";
import World from "@/components/World";
import Footer from "@/components/Footer";

export default function Home() {
  return (
    <>
      <main id="top">
        <Opening />
        <Note />
        <World />
      </main>
      <Footer />
    </>
  );
}
