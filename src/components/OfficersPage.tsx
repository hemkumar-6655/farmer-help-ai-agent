import { useEffect, useState } from 'react';
import { AlertTriangle, Building2, Clock, Loader2, Phone, Search } from 'lucide-react';
import type { OfficersResponse } from '../types';

export function OfficersPage() {
  const [data, setData] = useState<OfficersResponse | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/officers')
      .then((res) => {
        if (!res.ok) throw new Error('Unable to load officer demonstration records.');
        return res.json();
      })
      .then((payload: OfficersResponse) => setData(payload))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load officers.'))
      .finally(() => setLoading(false));
  }, []);

  const officers = data?.officers ?? [];
  const filtered = officers.filter((o) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      o.mandal.toLowerCase().includes(q) ||
      o.telugu_mandal.includes(query.trim()) ||
      o.district.toLowerCase().includes(q) ||
      o.name.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Fictional Data Disclaimer */}
      <div
        role="note"
        className="bg-[#FEF3C7] border border-[#F5D08A] rounded-xl p-4 flex items-start gap-3 text-[#78350F]"
      >
        <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-0.5 text-sm">
          <div className="font-semibold">
            FICTIONAL DEMONSTRATION RECORDS – NOT REAL GOVERNMENT OFFICER CONTACTS
          </div>
          <p className="text-xs leading-relaxed">
            Officer names, offices, and phone numbers shown below are fictional sample records for
            workshop demonstration purposes only.
          </p>
        </div>
      </div>

      {/* Mandal Search */}
      <section className="bg-white border border-[#DDE5DD] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-[#14231A]">
            Agriculture Officer Lookup
          </h2>
          <p className="text-sm text-[#54685B]">
            Search by mandal or district in English or Telugu for demonstration officer contacts.
          </p>
        </div>

        <div className="relative sm:w-72">
          <label htmlFor="officer-mandal-search" className="sr-only">
            Search mandal
          </label>
          <Search
            className="w-4 h-4 text-[#6A7D70] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            id="officer-mandal-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search mandal (e.g. Narasaraopet)"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#D2DCD2] text-sm text-[#14231A] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
          />
        </div>
      </section>

      {loading && (
        <div className="bg-white border border-[#DDE5DD] rounded-xl p-10 flex items-center justify-center gap-2 text-sm text-[#54685B]">
          <Loader2 className="w-4 h-4 animate-spin text-[#1B6B3A]" aria-hidden="true" />
          <span>Loading officer directory…</span>
        </div>
      )}

      {error && (
        <div role="alert" className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-5 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <div className="bg-white border border-[#DDE5DD] rounded-xl p-8 text-center text-sm text-[#54685B]">
          No fictional officer record found for &ldquo;{query}&rdquo;. Try Narasaraopet, Guntur,
          Tenali, Chilakaluripet, Sattenapalle, or Mangalagiri.
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((officer) => (
            <article
              key={officer.mandal}
              className="bg-white border border-[#DDE5DD] rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="text-xs text-[#1B6B3A] font-medium">
                  {officer.mandal} ({officer.telugu_mandal}) · {officer.district} District
                </div>
                <h3 className="font-display text-lg font-semibold text-[#14231A]">
                  {officer.name}
                </h3>
                <div className="text-xs text-[#54685B]">{officer.designation}</div>
              </div>

              <div className="space-y-2 text-sm text-[#344A3C] border-t border-[#EEF2EE] pt-3">
                <div className="flex items-start gap-2">
                  <Building2 className="w-4 h-4 text-[#5A7062] shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="text-xs leading-relaxed">{officer.office}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[#5A7062] shrink-0" aria-hidden="true" />
                  <span className="font-mono tabular-nums text-xs font-medium text-[#14231A]">
                    {officer.phone}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#5A7062] shrink-0" aria-hidden="true" />
                  <span className="text-xs text-[#54685B]">{officer.hours}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
