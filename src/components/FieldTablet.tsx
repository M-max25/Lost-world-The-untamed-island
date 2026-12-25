import React, { useState } from 'react';
import { SPECIES_LIST, SPECIES_MAP } from '../game/speciesData';
import { CRAFTING_RECIPES, canCraftRecipe } from '../game/survival';
import { BIOME_LABELS, ISLAND_RADIUS, LANDMARKS } from '../game/terrain';
import type { HudSnapshot, SpeciesId, WeatherType } from '../game/types';

export type TabletTab = 'species' | 'journal' | 'photos' | 'map' | 'inventory' | 'missions';

interface FieldTabletProps {
  hud: HudSnapshot;
  activeTab: TabletTab;
  readOnlyArchive?: boolean;
  onChangeTab: (tab: TabletTab) => void;
  onUseItem: (itemId: string) => void;
  onCraftRecipe: (recipeId: string) => void;
  onSetWeather: (weather: WeatherType) => void;
  onSetTime: (hours: number) => void;
  onClose: () => void;
}

export const FieldTablet: React.FC<FieldTabletProps> = ({
  hud,
  activeTab,
  readOnlyArchive = false,
  onChangeTab,
  onUseItem,
  onCraftRecipe,
  onSetWeather,
  onSetTime,
  onClose,
}) => {
  const [speciesFilter, setSpeciesFilter] = useState<'All' | 'Herbivore' | 'Carnivore' | 'Flying & Aquatic'>('All');
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<SpeciesId>(
    () => hud.discoveredSpeciesIds[0] ?? 'triceratops',
  );

  const discoveredSet = new Set(hud.discoveredSpeciesIds);
  const filteredSpecies =
    speciesFilter === 'All'
      ? SPECIES_LIST
      : SPECIES_LIST.filter((s) => s.category === speciesFilter);
  const selectedSpecies = SPECIES_MAP[selectedSpeciesId];
  const isSelectedDiscovered = discoveredSet.has(selectedSpeciesId) || readOnlyArchive;

  const tabs: { id: TabletTab; label: string }[] = [
    { id: 'species', label: `Species (${hud.discoveredSpeciesIds.length}/13)` },
    { id: 'journal', label: `Journal (${hud.journal.length})` },
    { id: 'photos', label: `Gallery (${hud.photos.length})` },
    { id: 'map', label: 'Island Map' },
    ...(!readOnlyArchive
      ? [
          { id: 'inventory' as TabletTab, label: 'Survival & Craft' },
          { id: 'missions' as TabletTab, label: 'Missions' },
        ]
      : []),
  ];

  // Map coordinate transform (-185..185 -> 0..420)
  const toMapX = (wx: number) => ((wx + ISLAND_RADIUS) / (ISLAND_RADIUS * 2)) * 420;
  const toMapY = (wz: number) => ((wz + ISLAND_RADIUS) / (ISLAND_RADIUS * 2)) * 420;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 md:p-8"
      style={{ backgroundColor: 'rgba(5, 9, 8, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Scientific Field Tablet"
    >
      <div
        className="w-full max-w-5xl h-[86vh] max-h-[760px] rounded-lg border border-[#d6e0d4]/20 flex flex-col overflow-hidden shadow-2xl"
        style={{ backgroundColor: '#0b1310' }}
      >
        {/* Top Tablet Header */}
        <div className="px-6 py-4 border-b border-[#d6e0d4]/12 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-wider text-[#f0f3ee]">
              {readOnlyArchive ? 'Expedition Research Archive' : 'Scientific Field Tablet'}
            </h2>
            <p className="text-xs text-[#9cb0a0] mt-0.5">
              {hud.biomeName} · Day {hud.dayNumber} · {hud.timeFormatted} · {hud.weatherLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded text-xs font-medium text-[#e4ece3] bg-[#16241e] hover:bg-[#21362d] border border-[#d6e0d4]/15 transition-colors cursor-pointer whitespace-nowrap"
          >
            Close (Esc)
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-[#d6e0d4]/10 flex items-center gap-1.5 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`px-3.5 py-2 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-[#d6b370] text-[#0c130f]'
                  : 'text-[#bcc8bc] hover:bg-[#15231d] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Main Content Area */}
        <div className="flex-1 overflow-y-auto tablet-scroll p-6">
          {/* SPECIES DATABASE TAB */}
          {activeTab === 'species' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full">
              <div className="lg:col-span-5 flex flex-col gap-3">
                <div className="flex items-center gap-1 p-1 rounded bg-[#111c17]">
                  {(['All', 'Herbivore', 'Carnivore', 'Flying & Aquatic'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSpeciesFilter(cat)}
                      className={`flex-1 py-1.5 px-2 text-xs rounded font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        speciesFilter === cat
                          ? 'bg-[#22352c] text-[#f0f3ee]'
                          : 'text-[#8ea090] hover:text-[#dce4da]'
                      }`}
                    >
                      {cat === 'Flying & Aquatic' ? 'Air & Sea' : cat}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5 max-h-[460px] overflow-y-auto tablet-scroll pr-1">
                  {filteredSpecies.map((sp) => {
                    const known = discoveredSet.has(sp.id) || readOnlyArchive;
                    const active = selectedSpeciesId === sp.id;
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => setSelectedSpeciesId(sp.id)}
                        className={`w-full text-left px-3.5 py-2.5 rounded border transition-colors cursor-pointer flex items-center justify-between ${
                          active
                            ? 'bg-[#172720] border-[#d6b370]/60 text-white'
                            : 'bg-[#0f1915] border-[#d6e0d4]/10 text-[#cbd6ca] hover:bg-[#14221c]'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-medium">
                            {known ? sp.commonName : 'Undiscovered Species'}
                          </div>
                          <div className="text-xs text-[#8ea090]">
                            {sp.category} · {sp.habitatBiomes.map((b) => BIOME_LABELS[b].replace('The ', '')).join(', ')}
                          </div>
                        </div>
                        <span className="text-xs font-mono-tabular text-[#d6b370]">
                          {known ? 'Cataloged' : 'Unscanned'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-7 bg-[#0f1915] border border-[#d6e0d4]/12 rounded-md p-6 flex flex-col justify-between">
                {isSelectedDiscovered ? (
                  <div className="space-y-5">
                    <div className="flex items-start justify-between gap-4 border-b border-[#d6e0d4]/10 pb-4">
                      <div>
                        <h3 className="font-display text-2xl font-semibold text-[#f3f5f0]">
                          {selectedSpecies.commonName}
                        </h3>
                        <p className="text-sm italic text-[#d6b370] mt-0.5">
                          {selectedSpecies.scientificName} · {selectedSpecies.historicalEpoch}
                        </p>
                      </div>
                      <div className="text-right text-xs text-[#a4b6a7] font-mono-tabular">
                        <div>Length {selectedSpecies.estimatedLengthMeters} m</div>
                        <div>Height {selectedSpecies.estimatedHeightMeters} m</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                      <div>
                        <div className="text-[#879989]">Diet</div>
                        <div className="text-[#ecf1eb] font-medium mt-0.5">{selectedSpecies.diet}</div>
                      </div>
                      <div>
                        <div className="text-[#879989]">Activity Cycle</div>
                        <div className="text-[#ecf1eb] font-medium mt-0.5">{selectedSpecies.activityCycle}</div>
                      </div>
                      <div>
                        <div className="text-[#879989]">Temperament</div>
                        <div className="text-[#ecf1eb] font-medium mt-0.5">{selectedSpecies.temperament}</div>
                      </div>
                      <div>
                        <div className="text-[#879989]">Track Print</div>
                        <div className="text-[#ecf1eb] font-medium mt-0.5 capitalize">
                          {selectedSpecies.trackType.replace(/-/g, ' ')}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3 text-sm text-[#d4ddd3] leading-relaxed">
                      <p>{selectedSpecies.description}</p>
                      <div className="p-3.5 rounded bg-[#14221b] border border-[#d6b370]/25 text-xs text-[#ded5be]">
                        <strong className="text-[#e3c382] font-semibold">Ecological Note: </strong>
                        {selectedSpecies.anachronismNote}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-semibold text-[#a5b7a7] mb-2">
                        Field Observation History
                      </div>
                      {(hud.speciesObservations[selectedSpeciesId] ?? []).length > 0 ? (
                        <ul className="space-y-1 text-xs text-[#d6dfd5] list-disc pl-4">
                          {hud.speciesObservations[selectedSpeciesId].map((obs, idx) => (
                            <li key={idx}>{obs}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-[#809283]">
                          Scan or photograph this species in the field to log live behavioral observations.
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center py-12 px-6">
                    <div className="w-16 h-16 rounded-full border border-[#d6e0d4]/20 flex items-center justify-center text-[#8fa191] mb-4 font-display text-2xl">
                      ?
                    </div>
                    <h3 className="font-display text-xl text-[#e8ece7]">Unidentified Wildlife</h3>
                    <p className="text-sm text-[#95a898] mt-2 max-w-md leading-relaxed">
                      Estimated habitat: {selectedSpecies.habitatBiomes.map((b) => BIOME_LABELS[b]).join(' or ')}.
                      Use the Field Scanner [Q] or Wildlife Camera [P] while observing this creature to unlock its full ecological dossier.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* FIELD JOURNAL TAB */}
          {activeTab === 'journal' && (
            <div className="space-y-4">
              {hud.journal.length === 0 ? (
                <p className="text-sm text-[#93a696]">No field entries recorded yet.</p>
              ) : (
                hud.journal.map((entry) => (
                  <article
                    key={entry.id}
                    className="p-5 rounded-md bg-[#0f1915] border border-[#d6e0d4]/12 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-4 text-xs text-[#9cb0a0]">
                      <span>
                        {entry.category} · {BIOME_LABELS[entry.biome]}
                      </span>
                      <span className="font-mono-tabular">{entry.simTimeFormatted}</span>
                    </div>
                    <h3 className="text-base font-semibold text-[#f1f4ee]">{entry.title}</h3>
                    <p className="text-sm text-[#d6b370]">{entry.summary}</p>
                    <p className="text-sm text-[#cdd7cc] leading-relaxed whitespace-pre-line">
                      {entry.body}
                    </p>
                  </article>
                ))
              )}
            </div>
          )}

          {/* WILDLIFE PHOTOGRAPHY GALLERY TAB */}
          {activeTab === 'photos' && (
            <div>
              {hud.photos.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <h3 className="font-display text-lg text-[#e8ece7]">Photography Archive Empty</h3>
                  <p className="text-sm text-[#96a999] max-w-md mx-auto">
                    Press [P] during exploration to raise your Scientific Camera. Adjust optical zoom and focal distance to capture dinosaurs behaving naturally.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {hud.photos.map((photo) => (
                    <figure
                      key={photo.id}
                      className="rounded-md overflow-hidden bg-[#0f1915] border border-[#d6e0d4]/14 flex flex-col"
                    >
                      <div className="aspect-video bg-[#070d0a] relative overflow-hidden">
                        {photo.dataUrl ? (
                          <img
                            src={photo.dataUrl}
                            alt={`${photo.speciesName} photographed in ${BIOME_LABELS[photo.biome]}`}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-[#879989]">
                            Field Capture
                          </div>
                        )}
                      </div>
                      <figcaption className="p-3.5 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#f1f4ee]">{photo.speciesName}</span>
                          <span className="font-mono-tabular text-[#d6b370] font-semibold">
                            Grade {photo.qualityGrade} ({photo.qualityScore})
                          </span>
                        </div>
                        <p className="text-xs text-[#9fb1a1]">{photo.caption}</p>
                        <div className="text-[11px] text-[#7c8e7f] font-mono-tabular pt-1">
                          {photo.timestamp} · {BIOME_LABELS[photo.biome]}
                        </div>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* INTERACTIVE ISLAND TOPOGRAPHIC MAP TAB */}
          {activeTab === 'map' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 flex justify-center">
                <svg
                  viewBox="0 0 420 420"
                  className="w-full max-w-[440px] h-auto rounded-md border border-[#d6e0d4]/15"
                  style={{ backgroundColor: '#0c2328' }}
                  role="img"
                  aria-label="Topographic map of The Untamed Island"
                >
                  {/* Ocean depth contour rings */}
                  <circle cx="210" cy="210" r="190" fill="#102f35" />
                  <circle cx="210" cy="210" r="172" fill="#173e44" />

                  {/* Main Island Landmass silhouette */}
                  <path
                    d="M 210 42 C 292 44, 355 92, 362 178 C 368 260, 326 346, 232 360 C 138 370, 66 322, 54 226 C 42 138, 118 40, 210 42 Z"
                    fill="#273e24"
                    stroke="#9c8f6e"
                    strokeWidth="5"
                  />

                  {/* Biome zones */}
                  {/* Mountains NW */}
                  <circle cx="122" cy="126" r="52" fill="#525a54" opacity="0.68" />
                  {/* Volcanic Caldera NE */}
                  <circle cx="305" cy="134" r="52" fill="#47332d" opacity="0.78" />
                  <circle cx="308" cy="132" r="14" fill="#9c4828" opacity="0.75" />
                  {/* Ancient Swamp W */}
                  <circle cx="112" cy="236" r="46" fill="#22362d" opacity="0.82" />
                  {/* Meandering River Valley */}
                  <path
                    d="M 185 140 Q 220 190 198 245 T 212 355"
                    fill="none"
                    stroke="#2f7e8a"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />

                  {/* Landmarks */}
                  {LANDMARKS.map((lm) => {
                    const mx = toMapX(lm.x);
                    const my = toMapY(lm.z);
                    const fill =
                      lm.kind === 'station'
                        ? '#5fd3b3'
                        : lm.kind === 'cave'
                          ? '#d6824d'
                          : lm.kind === 'wreckage'
                            ? '#e5b869'
                            : '#c7d3c6';
                    return (
                      <g key={lm.id}>
                        <rect
                          x={mx - 4}
                          y={my - 4}
                          width="8"
                          height="8"
                          transform={`rotate(45 ${mx} ${my})`}
                          fill={fill}
                        />
                        <text
                          x={mx + 8}
                          y={my + 3}
                          fill="#e5ece4"
                          fontSize="9.5"
                          fontFamily="'Plus Jakarta Sans', sans-serif"
                        >
                          {lm.name.split(' ')[0]} {lm.name.split(' ')[1] ?? ''}
                        </text>
                      </g>
                    );
                  })}

                  {/* Scanned Wildlife Sightings */}
                  {hud.creatureMarkers
                    .filter((c) => c.scanned)
                    .map((c) => (
                      <circle
                        key={c.id}
                        cx={toMapX(c.x)}
                        cy={toMapY(c.z)}
                        r="3.2"
                        fill="#78e0b8"
                        opacity="0.9"
                      />
                    ))}

                  {/* Player Research Camps */}
                  {hud.camps.map((camp) => (
                    <polygon
                      key={camp.id}
                      points={`${toMapX(camp.x)},${toMapY(camp.z) - 6} ${toMapX(camp.x) + 6},${toMapY(camp.z) + 5} ${toMapX(camp.x) - 6},${toMapY(camp.z) + 5}`}
                      fill="#f2a94b"
                    />
                  ))}

                  {/* Live Player Position & Heading Arrow */}
                  {!hud.inCave && (
                    <g
                      transform={`translate(${toMapX(hud.playerX)}, ${toMapY(hud.playerZ)}) rotate(${hud.headingDeg})`}
                    >
                      <polygon points="0,-9 6,6 0,3 -6,6" fill="#ffffff" stroke="#0b1310" strokeWidth="1.2" />
                    </g>
                  )}
                </svg>
              </div>

              <div className="lg:col-span-5 space-y-5">
                <div className="p-4 rounded bg-[#0f1915] border border-[#d6e0d4]/12 space-y-2 text-xs">
                  <div className="font-semibold text-[#f0f3ee] text-sm">Current Coordinates</div>
                  <div className="font-mono-tabular text-[#d6b370]">
                    {hud.inCave
                      ? 'SUBTERRANEAN CAVERN SECTOR'
                      : `X ${hud.playerX}m · Z ${hud.playerZ}m · Elevation ${hud.playerY}m`}
                  </div>
                  <div className="text-[#9fb1a1]">Region: {hud.biomeName}</div>
                </div>

                <div className="p-4 rounded bg-[#0f1915] border border-[#d6e0d4]/12 space-y-2.5 text-xs">
                  <div className="font-semibold text-[#f0f3ee] text-sm">Island Regions (7 Biomes)</div>
                  <ul className="space-y-1.5 text-[#c7d2c6]">
                    <li>Center-South — The Ancient Jungle (Crash Site & Cave Entrance)</li>
                    <li>Central Corridor — The River Valley (Waterfalls & Bio-Station Alpha)</li>
                    <li>Northeast — The Volcanic Caldera (Geothermal Rig & Carnotaurus)</li>
                    <li>Northwest — Cloudcrest Mountains (Alpine Overlook & Pteranodons)</li>
                    <li>West — The Ancient Swamp (Mire Outpost & Night Bioluminescence)</li>
                    <li>South — Pelagic Coastline (Cove, Plesiosaurus & Mosasaurus)</li>
                    <li>East Cavern — Subterranean World (Fossils & Restricted Vault B)</li>
                  </ul>
                </div>

                {!readOnlyArchive && (
                  <div className="p-4 rounded bg-[#0f1915] border border-[#d6e0d4]/12 space-y-3 text-xs">
                    <div className="font-semibold text-[#f0f3ee] text-sm">
                      Field Observation Time & Weather Preview
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: 'Dawn (06:15)', h: 6.25 },
                        { label: 'Midday (12:00)', h: 12 },
                        { label: 'Sunset (18:10)', h: 18.16 },
                        { label: 'Night (22:30)', h: 22.5 },
                      ].map((t) => (
                        <button
                          key={t.label}
                          type="button"
                          onClick={() => onSetTime(t.h)}
                          className="px-2.5 py-1.5 rounded bg-[#16251f] hover:bg-[#21362e] text-[#dce5db] cursor-pointer"
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['clear', 'fog', 'rain', 'storm'] as WeatherType[]).map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => onSetWeather(w)}
                          className={`px-2.5 py-1.5 rounded capitalize cursor-pointer ${
                            hud.weather === w
                              ? 'bg-[#d6b370] text-[#0b1310] font-semibold'
                              : 'bg-[#16251f] hover:bg-[#21362e] text-[#dce5db]'
                          }`}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SURVIVAL INVENTORY & CRAFTING TAB */}
          {activeTab === 'inventory' && !readOnlyArchive && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 space-y-3">
                <h3 className="text-sm font-semibold text-[#f0f3ee]">Expedition Pack</h3>
                {hud.inventory.length === 0 ? (
                  <p className="text-xs text-[#8fa191]">Your field pack is empty. Gather plants or salvage wreckage.</p>
                ) : (
                  <div className="space-y-2">
                    {hud.inventory.map((item) => {
                      const usable = item.category === 'consumable' || item.category === 'equipment';
                      return (
                        <div
                          key={item.id}
                          className="p-3.5 rounded bg-[#0f1915] border border-[#d6e0d4]/12 flex items-center justify-between gap-4"
                        >
                          <div>
                            <div className="text-sm font-medium text-[#eef2ec]">
                              {item.name}{' '}
                              <span className="font-mono-tabular text-xs text-[#d6b370]">×{item.quantity}</span>
                            </div>
                            <p className="text-xs text-[#98aa9a] mt-0.5">{item.description}</p>
                          </div>
                          {usable && (
                            <button
                              type="button"
                              onClick={() => onUseItem(item.id)}
                              className="px-3 py-1.5 rounded text-xs font-semibold bg-[#d6b370] hover:bg-[#e4c485] text-[#0c130f] cursor-pointer whitespace-nowrap"
                            >
                              {item.id === 'camp_kit' ? 'Deploy Camp' : 'Use'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 space-y-3">
                <h3 className="text-sm font-semibold text-[#f0f3ee]">Field Crafting Bench</h3>
                <div className="space-y-2.5">
                  {CRAFTING_RECIPES.map((recipe) => {
                    const craftable = canCraftRecipe(hud.inventory, recipe);
                    return (
                      <div
                        key={recipe.id}
                        className="p-3.5 rounded bg-[#0f1915] border border-[#d6e0d4]/12 flex items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="text-sm font-medium text-[#eef2ec]">{recipe.resultName}</div>
                          <p className="text-xs text-[#98aa9a]">{recipe.description}</p>
                          <div className="text-[11px] font-mono-tabular text-[#b8c6b9]">
                            Requires: {recipe.ingredients.map((i) => `${i.count}× ${i.name}`).join(' + ')}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!craftable}
                          onClick={() => onCraftRecipe(recipe.id)}
                          className={`px-3.5 py-2 rounded text-xs font-semibold whitespace-nowrap ${
                            craftable
                              ? 'bg-[#5fd3b3] hover:bg-[#7ae0c4] text-[#08120e] cursor-pointer'
                              : 'bg-[#17231e] text-[#667869] cursor-not-allowed'
                          }`}
                        >
                          Craft
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* MISSIONS & ECOSYSTEM IMPACT TAB */}
          {activeTab === 'missions' && !readOnlyArchive && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 space-y-3">
                <h3 className="text-sm font-semibold text-[#f0f3ee]">Expedition Directives</h3>
                {hud.missions.map((m) => (
                  <div
                    key={m.id}
                    className={`p-4 rounded border ${
                      m.completed
                        ? 'bg-[#10211a] border-[#5fd3b3]/35'
                        : 'bg-[#0f1915] border-[#d6e0d4]/12'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-[#f1f4ee]">
                        {m.title}
                      </span>
                      <span className="text-xs font-mono-tabular text-[#d6b370]">
                        {m.completed ? 'Completed' : `${m.progress} / ${m.target}`}
                      </span>
                    </div>
                    <p className="text-xs text-[#9fb1a1] mt-1">{m.description}</p>
                  </div>
                ))}
              </div>

              <div className="lg:col-span-4 space-y-4">
                <div className="p-4 rounded bg-[#0f1915] border border-[#d6e0d4]/12 space-y-3">
                  <h3 className="text-sm font-semibold text-[#f0f3ee]">Ecological Impact</h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#98aa9a]">Wildlife Disturbance</span>
                      <span className="font-mono-tabular text-[#e6ece5]">{hud.ecosystemImpact.disturbanceLevel}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#98aa9a]">Tracks Analyzed</span>
                      <span className="font-mono-tabular text-[#e6ece5]">{hud.ecosystemImpact.tracksExamined}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#98aa9a]">Juveniles Hatched</span>
                      <span className="font-mono-tabular text-[#e6ece5]">{hud.ecosystemImpact.eggsHatched}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#98aa9a]">Research Camps Active</span>
                      <span className="font-mono-tabular text-[#e6ece5]">{hud.camps.length}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#98aa9a]">Plants Harvested</span>
                      <span className="font-mono-tabular text-[#e6ece5]">{hud.ecosystemImpact.plantsHarvested}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
