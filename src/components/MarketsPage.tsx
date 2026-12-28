import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import type { MarketPricesResponse } from '../types';
import { formatINR } from '../utils/session';

export function MarketsPage() {
  const [data, setData] = useState<MarketPricesResponse | null>(null);
  const [selectedCrop, setSelectedCrop] = useState<string>('all');
  const [selectedMarket, setSelectedMarket] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/markets')
      .then((res) => {
        if (!res.ok) throw new Error('Unable to load sample market prices.');
        return res.json();
      })
      .then((payload: MarketPricesResponse) => setData(payload))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load market prices.'))
      .finally(() => setLoading(false));
  }, []);

  const allCrops = data ? Array.from(new Set(data.records.map((r) => r.crop))) : [];
  const allMarkets = data?.markets ?? [];

  const filtered = (data?.records ?? []).filter((r) => {
    const cropOk = selectedCrop === 'all' || r.crop === selectedCrop;
    const marketOk = selectedMarket === 'all' || r.market === selectedMarket;
    return cropOk && marketOk;
  });

  return (
    <div className="space-y-6">
      {/* Mandatory Sample Data Warning */}
      <div
        role="note"
        className="bg-[#FEF3C7] border border-[#F5D08A] rounded-xl p-4 flex items-start gap-3 text-[#78350F]"
      >
        <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-0.5 text-sm">
          <div className="font-semibold">SAMPLE DATA – NOT A LIVE MARKET PRICE</div>
          <p className="text-xs leading-relaxed">
            These are sample demonstration prices, not verified live market prices. Do not use them
            for real selling or financial decisions.
          </p>
        </div>
      </div>

      {/* Filters */}
      <section className="bg-white border border-[#DDE5DD] rounded-xl p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-[#14231A]">
            Market Price Lookup (Sample Dataset)
          </h2>
          <p className="text-sm text-[#54685B]">
            Six crops across three markets · Quoted in INR per quintal (100 kg)
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="market-crop-filter" className="text-xs font-medium text-[#405447]">
              Crop
            </label>
            <select
              id="market-crop-filter"
              value={selectedCrop}
              onChange={(e) => setSelectedCrop(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#D2DCD2] bg-white text-sm text-[#14231A] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
            >
              <option value="all">All crops (6)</option>
              {allCrops.map((crop) => (
                <option key={crop} value={crop}>
                  {crop}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="market-name-filter" className="text-xs font-medium text-[#405447]">
              Market
            </label>
            <select
              id="market-name-filter"
              value={selectedMarket}
              onChange={(e) => setSelectedMarket(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#D2DCD2] bg-white text-sm text-[#14231A] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
            >
              <option value="all">All markets (3)</option>
              {allMarkets.map((market) => (
                <option key={market} value={market}>
                  {market}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {loading && (
        <div className="bg-white border border-[#DDE5DD] rounded-xl p-10 flex items-center justify-center gap-2 text-sm text-[#54685B]">
          <Loader2 className="w-4 h-4 animate-spin text-[#1B6B3A]" aria-hidden="true" />
          <span>Loading sample market prices…</span>
        </div>
      )}

      {error && (
        <div role="alert" className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-5 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {!loading && !error && (
        <section className="bg-white border border-[#DDE5DD] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="bg-[#F4F7F4] border-b border-[#E2E8E2] text-xs font-semibold text-[#405447]">
                  <th className="px-5 py-3.5">Crop</th>
                  <th className="px-5 py-3.5">Market</th>
                  <th className="px-5 py-3.5 text-right">Min (Sample)</th>
                  <th className="px-5 py-3.5 text-right">Modal (Sample)</th>
                  <th className="px-5 py-3.5 text-right">Max (Sample)</th>
                  <th className="px-5 py-3.5">Unit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EE]">
                {filtered.map((row) => (
                  <tr
                    key={`${row.crop}-${row.market}`}
                    className="hover:bg-[#F9FBF9] transition-colors"
                  >
                    <td className="px-5 py-3.5 font-medium text-[#14231A]">
                      {row.crop}{' '}
                      <span className="text-xs font-normal text-[#5A7062]">
                        ({row.telugu_crop})
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-[#344A3C]">{row.market}</td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#54685B]">
                      {formatINR(row.min_price)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums font-semibold text-[#14532D]">
                      {formatINR(row.price)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#54685B]">
                      {formatINR(row.max_price)}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#5A7062]">{row.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-3 border-t border-[#E8EEE8] bg-[#FAFCFA] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#54685B]">
            <span>Showing {filtered.length} sample record(s)</span>
            <span className="font-medium text-[#92400E]">SAMPLE DATA – NOT A LIVE MARKET PRICE</span>
          </div>
        </section>
      )}
    </div>
  );
}
