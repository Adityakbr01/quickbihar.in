import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import TopHomeCarousel from "@/src/components/common/carousel/TopHomeCarousel";
import { useColors } from "@/src/features/Jewelery/hooks/useColors";
import { AnnouncementBar } from "../components/AnnouncementBar";
import { Header } from "../components/Header";
import { BestsellerSection } from "../sections/BestsellerSection";
import { FaqSection } from "../sections/FaqSection";
import { FeaturedCollections } from "../sections/FeaturedCollections";
import { FestiveCampaign } from "../sections/FestiveCampaign";
import { GiftingSection } from "../sections/GiftingSection";
import { HeritageSection } from "../sections/HeritageSection";
import { NewArrivals } from "../sections/NewArrivals";
import { NewsletterSection } from "../sections/NewsletterSection";
import { OccasionsSection } from "../sections/OccasionsSection";

export default function JeweleryHomeScreen() {
  const colors = useColors();
  const queryClient = useQueryClient();

  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: ["jewelery-categories"] });
  }, [queryClient]);

  return (
    <div
      className="flex min-h-screen flex-col"
      style={{ backgroundColor: colors.ivory }}
    >
      {/* Single H1 per page (audit: missing-h1) — matches prerender shell. */}
      <h1 className="sr-only">
        Buy Jewellery Online in Buxar, Bihar — BIS-Hallmarked Gold with Home
        Delivery | QuickBihar
      </h1>
      <Header />
      <div className="flex-1 pb-8 md:pb-16">
        <AnnouncementBar />
        <TopHomeCarousel vertical="JEWELERY" />

        <FeaturedCollections />
        <NewArrivals />
        <OccasionsSection />
        <HeritageSection />
        <BestsellerSection />
        <FestiveCampaign />
        {/* Testimonials hidden until real verified reviews exist. */}
        <GiftingSection />
        <FaqSection />
        <NewsletterSection />
      </div>
    </div>
  );
}
