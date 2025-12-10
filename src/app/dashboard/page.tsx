"use client";

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { toast } from 'sonner';

// Define types for the dashboard data
type Stats = {
  totalModels: number;
  activeConfigurations: number;
  pendingApprovals: number;
};

type RecentActivity = {
  action: string;
  modelName: string;
  user: string;
  dateTime: string;
};

const StatsCard = ({ title, value, isPrimary = false }: { title: string; value: number; isPrimary?: boolean }) => (
  <div className="flex min-w-[158px] flex-1 flex-col gap-2 rounded-xl p-6 bg-[#111722] border border-white/10">
    <p className="text-white text-base font-medium leading-normal">{title}</p>
    <p className={`${isPrimary ? 'text-primary' : 'text-white'} tracking-tight text-4xl font-bold leading-tight`}>{value}</p>
  </div>
);

const QuickActionCard = ({ title, description, icon, link, linkText }: { title: string; description: string; icon: string; link: string; linkText: string; }) => (
  <a className="group flex flex-col justify-between p-6 rounded-xl bg-[#111722] border border-white/10 hover:border-primary transition-colors" href={link}>
    <div>
      <div className="bg-primary/20 rounded-lg size-12 flex items-center justify-center mb-4">
        <span className="material-symbols-outlined text-primary text-3xl">{icon}</span>
      </div>
      <h3 className="text-white text-lg font-bold">{title}</h3>
      <p className="text-[#92a4c9] text-sm mt-1">{description}</p>
    </div>
    <p className="text-primary text-sm font-bold mt-6 flex items-center gap-2">{linkText} <span className="material-symbols-outlined transition-transform group-hover:translate-x-1">arrow_forward</span></p>
  </a>
);

export default function DashboardHomePage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const data = await api.get('/dashboard');
        setStats(data.stats);
        setRecentActivity(data.recentActivity);
      } catch (error) {
        toast.error('Failed to fetch dashboard data.');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  if (loading) {
    return <div className="text-white">Loading...</div>;
  }

  return (
    <>
      <div className="flex flex-wrap justify-between gap-3">
        <p className="text-white text-4xl font-black leading-tight tracking-[-0.033em] min-w-72">Welcome back, John!</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
        <StatsCard title="Total 3D Models" value={stats?.totalModels ?? 0} />
        <StatsCard title="Active Configurations" value={stats?.activeConfigurations ?? 0} />
        <StatsCard title="Pending Approvals" value={stats?.pendingApprovals ?? 0} isPrimary />
      </div>

      <h2 className="text-white text-[22px] font-bold leading-tight tracking-[-0.015em] mt-12 mb-4">Quick Actions</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <QuickActionCard
          title="Manage 3D Models"
          description="Browse, edit, and organize all existing 3D models in the library."
          icon="view_in_ar"
          link="/products"
          linkText="Go to Models"
        />
        <QuickActionCard
          title="Add New 3D Model"
          description="Upload and configure a new 3D model to add to the product configurator."
          icon="add_box"
          link="/products/new"
          linkText="Add Model"
        />
      </div>

      <h2 className="text-white text-[22px] font-bold leading-tight tracking-[-0.015em] mt-12 mb-4">Recent Activity</h2>
      <div className="bg-[#111722] rounded-xl border border-white/10 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-white/10">
              <tr>
                <th className="p-4 text-sm font-semibold text-white/70">Action</th>
                <th className="p-4 text-sm font-semibold text-white/70">Model Name</th>
                <th className="p-4 text-sm font-semibold text-white/70">User</th>
                <th className="p-4 text-sm font-semibold text-white/70">Date/Time</th>
              </tr>
            </thead>
            <tbody>
              {recentActivity.map((activity, index) => (
                <tr key={index} className="border-b border-white/10 last:border-b-0">
                  <td className="p-4 text-white/90 text-sm">{activity.action}</td>
                  <td className="p-4 text-white/90 text-sm font-medium">{activity.modelName}</td>
                  <td className="p-4 text-white/70 text-sm">{activity.user}</td>
                  <td className="p-4 text-white/70 text-sm">{activity.dateTime}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
