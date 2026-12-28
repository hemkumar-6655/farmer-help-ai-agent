import { useEffect, useState } from 'react';
import { Loader2, Search, Sprout } from 'lucide-react';
import type { CropInfo } from '../types';

const CROP_IMAGES: Record<string, string> = {
  chilli: '/src/assets/images/crop_chilli_1798433185122.jpg',
  paddy: '/src/assets/images/crop_paddy_1798433184998.jpg',
  cotton: '/src/assets/images/crop_cotton_1798433186282.jpg',
  tomato: '/src/assets/images/crop_tomato_1798433186398.jpg',
};

function CropVisual({ crop }: { crop: CropInfo }) {
  const [failed, setFailed] = useState(false);
  const src = CROP_IMAGES[crop.id];

  if (src && !failed) {
    return (
      <div className="aspect-[4/3] md:aspect-auto md:h-full w-full overflow-hidden bg-[#EEF3EE]">
        <img
          src={src}
          alt={`${crop.name} crop growing in field`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`aspect-[4/3] md:aspect-auto md:h-full w-full flex flex-col items-center justify-center p-6 text-center ${
        crop.id === 'maize'
          ? 'bg-gradient-to-br from-[#FBF4DC] via-[#F2E2A9] to-[#E5CB76] text-[#4C3A06]'
          : 'bg-gradient-to-br from-[#F4EDE1] via-[#E8D9BF] to-[#DAC39D] text-[#493416]'
      }`}
    >
      <Sprout className="w-10 h-10 mb-2 opacity-80" aria-hidden="true" />
      <div className="font-display font-bold text-xl">{crop.name}</div>
      <div className="text-sm opacity-85 mt-0.5">{crop.telugu_name}</div>
    </div>
  );
}

export function CropsPage() {
  const [crops, setCrops] = useState<CropInfo[]>([]);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>('chilli');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/crops')
      .then((res) => {
        if (!res.ok) throw new Error('Unable to load crop records.');
        return res.json();
      })
      .then((data: { crops?: CropInfo[] }) => {
        const list = data.crops ?? [];
        setCrops(list);
        if (list.length > 0 && !list.some((c) => c.id === selectedId)) {
          setSelectedId(list[0].id);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load crops.'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = crops.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.telugu_name.includes(query.trim()) ||
      c.season.toLowerCase().includes(q) ||
      c.soil.toLowerCase().includes(q)
    );
  });

  const selected = filtered.find((c) => c.id === selectedId) ?? filtered[0] ?? null;

  return (
    <div className="space-y-6">
      <section className="bg-white border border-[#DDE5DD] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-[#14231A]">
            Crop Growing Guide
          </h2>
          <p className="text-sm text-[#54685B]">
            Search six crops for season, soil, water requirement, and irrigation guidance.
          </p>
        </div>

        <div className="relative sm:w-72">
          <label htmlFor="crop-search-input" className="sr-only">
            Search crops
          </label>
          <Search
            className="w-4 h-4 text-[#6A7D70] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            id="crop-search-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search crop (e.g. Chilli, మిర్చి)"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#D2DCD2] text-sm text-[#14231A] focus:outline-none focus:ring-2 focus:ring-[#1B6B3A]"
          />
        </div>
      </section>

      {loading && (
        <div className="bg-white border border-[#DDE5DD] rounded-xl p-10 flex items-center justify-center gap-2 text-sm text-[#54685B]">
          <Loader2 className="w-4 h-4 animate-spin text-[#1B6B3A]" aria-hidden="true" />
          <span>Loading crop database…</span>
        </div>
      )}

      {error && (
        <div role="alert" className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-5 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <div className="bg-white border border-[#DDE5DD] rounded-xl p-8 text-center text-sm text-[#54685B]">
          No crop matches &ldquo;{query}&rdquo;. Try Chilli, Cotton, Paddy, Maize, Groundnut, or Tomato.
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6 items-start">
          {/* Crop selector list */}
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5">
            {filtered.map((crop) => {
              const active = selected?.id === crop.id;
              return (
                <button
                  key={crop.id}
                  type="button"
                  onClick={() => setSelectedId(crop.id)}
                  className={`text-left px-4 py-3 rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B3A] ${
                    active
                      ? 'bg-[#EAF3EC] border-[#1B6B3A] text-[#14532D]'
                      : 'bg-white border-[#DDE5DD] text-[#14231A] hover:bg-[#F7F9F7]'
                  }`}
                >
                  <div className="font-display font-semibold text-sm">{crop.name}</div>
                  <div className="text-xs text-[#54685B] mt-0.5">
                    {crop.telugu_name} · {crop.duration_days}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detailed crop card */}
          {selected && (
            <article className="bg-white border border-[#DDE5DD] rounded-xl overflow-hidden">
              <div className="grid grid-cols-1 md:grid-cols-[300px_1fr] items-stretch">
                <CropVisual crop={selected} />
                <div className="p-6 flex flex-col justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs text-[#54685B]">
                      {selected.scientific_name} · {selected.duration_days} · Spacing {selected.spacing}
                    </div>
                    <h3 className="font-display text-2xl font-bold text-[#14231A]">
                      {selected.name}{' '}
                      <span className="font-normal text-[#4A5E52] text-xl">
                        ({selected.telugu_name})
                      </span>
                    </h3>
                  </div>

                  <dl className="space-y-3 text-sm">
                    <div>
                      <dt className="text-xs font-semibold text-[#1B6B3A]">Season</dt>
                      <dd className="text-[#1F3327] mt-0.5">{selected.season}</dd>
                      <dd className="text-xs text-[#54685B] mt-0.5">{selected.telugu_season}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-[#1B6B3A]">Soil Requirements</dt>
                      <dd className="text-[#1F3327] mt-0.5">{selected.soil}</dd>
                      <dd className="text-xs text-[#54685B] mt-0.5">{selected.telugu_soil}</dd>
                    </div>
                  </dl>
                </div>
              </div>

              <div className="border-t border-[#E8EEE8] p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <h4 className="text-xs font-semibold text-[#1B6B3A]">
                    Water Requirements &amp; Growing Conditions
                  </h4>
                  <p className="text-sm text-[#1F3327] leading-relaxed">
                    {selected.water_requirement}
                  </p>
                  <p className="text-sm text-[#405447] leading-relaxed">
                    {selected.growing_conditions}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <h4 className="text-xs font-semibold text-[#1B6B3A]">
                    Irrigation Guidance (నీటి పారుదల సూచనలు)
                  </h4>
                  <p className="text-sm text-[#1F3327] leading-relaxed">
                    {selected.irrigation_info}
                  </p>
                  <p className="text-xs text-[#54685B] leading-relaxed pt-1">
                    {selected.telugu_irrigation}
                  </p>
                </div>
              </div>
            </article>
          )}
        </div>
      )}
    </div>
  );
}
