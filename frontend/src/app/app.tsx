import { Navigate, Routes, Route } from "react-router";
import { Layout } from "@/app/layout/layout";
import { Home } from "@/app/home/home";
import { Leaderboard } from "@/app/leaderboard/leaderboard";
import { Quests } from "@/app/quests/quests";
import { Campaign } from "@/app/quests/campaign";
import { Faq } from "@/app/faq/faq";
import { InkPoints } from "@/app/ink-points/ink-points";
import { Whitelist } from "@/app/whitelist/whitelist";
import { Profile } from "@/app/profile/profile";
import { Statistics } from "@/app/admin/statistics";
import { Growth } from "@/app/admin/growth";
import { SocialAdmin } from "@/app/admin/social";
import { WhitelistAdmin } from "@/app/admin/whitelist";
import { XpGrants } from "@/app/admin/xp-grants";
import { AdminUser } from "@/app/admin/user";
import { NotFound } from "@/app/not-found/not-found";

export const App = () => {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/quests" element={<Quests />} />
        <Route path="/quests/:slug" element={<Campaign />} />
        <Route path="/faq" element={<Faq />} />
        <Route path="/nfts" element={<Whitelist />} />
        <Route path="/ink-points" element={<InkPoints />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/admin" element={<Statistics />} />
        <Route path="/admin/growth" element={<Growth />} />
        <Route path="/admin/social" element={<SocialAdmin />} />
        {/* The page's old address. */}
        <Route
          path="/admin/posts"
          element={<Navigate to="/admin/social" replace />}
        />
        <Route path="/admin/whitelist" element={<WhitelistAdmin />} />
        <Route path="/admin/xp" element={<XpGrants />} />
        <Route path="/admin/users" element={<AdminUser />} />
        <Route path="/admin/users/:address" element={<AdminUser />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
};
