import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Report } from "@/types";
import { Card } from "@/components/ui/Card";
import { formatCurrency } from "@/utils/format";

export function AnalyticsDashboard({ report }: { report: Report }) {
  const stats = [
    ["Active users", report.traffic.activeUsers],
    ["Searches", report.traffic.searches],
    ["Comparisons viewed", report.traffic.comparisonViews],
    ["Pharmacy click-outs", report.traffic.clickOuts],
    ["Conversion rate", `${report.conversionRatePct}%`],
    ["Estimated savings", formatCurrency(report.totalSavings)],
  ] as const;
  return (
    <div className="grid gap-4">
      <p className="text-sm text-slate-500">Last {report.days} days</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {stats.map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="text-sm text-slate-500">{label}</p>
            <strong className="mt-1 block text-2xl text-ink">{value}</strong>
          </Card>
        ))}
      </div>
      <div className={`grid gap-4 ${report.mostCompared.length ? "lg:grid-cols-2" : ""}`}>
        <Card className="p-4">
          <h3 className="mb-4 font-bold text-ink">Daily activity</h3>
          {report.daily.length ? (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={report.daily}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="day" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="searches" name="Searches" stroke="#15A377" strokeWidth={2} />
                  <Line type="monotone" dataKey="comparisonViews" name="Comparisons" stroke="#2378C8" strokeWidth={2} />
                  <Line type="monotone" dataKey="clickOuts" name="Click-outs" stroke="#E9A23B" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No activity yet.</p>
          )}
        </Card>
        {report.mostCompared.length > 0 && (
          <Card className="p-4">
            <h3 className="mb-4 font-bold text-ink">Most compared</h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.mostCompared}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Views" fill="#2378C8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
