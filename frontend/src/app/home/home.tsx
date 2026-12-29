import { useState } from "react";
import { HomeDailyQuests } from "@/app/home/daily-quests";
import { HomeProgress } from "@/app/home/progress";
import { HomeIntro } from "@/app/home/intro";
import { HomeNews } from "@/app/home/news";
import { getLatestNews } from "@/app/home/news-items";
import { HomeWeeklyMissions } from "@/app/home/weekly-missions";

export const Home = () => {
  const [news] = useState(getLatestNews);

  return (
    <section className="w-full flex flex-col gap-4">
      {/* Two cards to a row at one height: the intro and the updates (the
          intro alone takes the row when there are no recent ones), then
          the daily quests and progress; the weekly missions take the whole
          last row. On phones it's one column in this order, except that the
          updates go right above the weekly missions, so the daily quests and
          the check-in stay near the top. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-10">
        <div
          className={`*:h-full ${news.length > 0 ? "lg:col-span-7" : "lg:col-span-full"}`}
        >
          <HomeIntro />
        </div>

        {news.length > 0 && (
          <div className="*:h-full max-lg:order-1 lg:col-span-3">
            <HomeNews slides={news} />
          </div>
        )}

        <div className="lg:col-span-7">
          <HomeDailyQuests />
        </div>

        <div className="lg:col-span-3">
          <HomeProgress />
        </div>

        <div className="max-lg:order-2 lg:col-span-full">
          <HomeWeeklyMissions />
        </div>
      </div>
    </section>
  );
};
