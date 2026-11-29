import { CategoryBar } from "../components/CategoryBar";
import { CreatorCTA } from "../components/CreatorCTA";
import { CreatorsSection } from "../components/CreatorsSection";
import { Footer } from "../components/Footer";
import { Header } from "../components/Header";
import { Hero } from "../components/Hero";
import { TrustBar } from "../components/TrustBar";

export default function Home() {
  return (
    <div className="min-h-screen bg-white">
      <Header />
      <main>
        <Hero />
        <CategoryBar />
        <CreatorsSection />
        <CreatorCTA />
        <TrustBar />
      </main>
      <Footer />
    </div>
  );
}
