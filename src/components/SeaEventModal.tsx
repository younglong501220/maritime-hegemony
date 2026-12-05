import React from "react";
import { Anchor, CloudLightning, Flame, Skull } from "lucide-react";
import { ActiveSeaEvent } from "../types/game";

interface SeaEventModalProps {
  event: ActiveSeaEvent | null;
  onSelectChoice: (choiceId: string) => void;
}

export const SeaEventModal: React.FC<SeaEventModalProps> = ({ event, onSelectChoice }) => {
  if (!event) return null;

  const EventIcon =
    event.type === "pirate" ? Skull : event.type === "storm" ? CloudLightning : Anchor;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060f1c]/70 p-4">
      <div className="w-full max-w-[520px] rounded-xl border-2 border-[#8c6419] bg-gradient-to-br from-[#f6ebd4] via-[#e8d3ab] to-[#d2b482] p-6 text-[#2c1d0f] shadow-2xl outline outline-2 -outline-offset-6 outline-[#cfa13a]">
        <div className="mb-3 flex items-center gap-2 border-b border-[#8c6419]/35 pb-2.5">
          <EventIcon className="h-5 w-5 text-[#8f221e]" />
          <h2 className="text-lg font-black text-[#2f1b0a]">{event.title}</h2>
        </div>

        <div className="mb-4 rounded-lg border border-dashed border-[#8c6419]/50 bg-[#fffaec]/70 p-3.5 text-sm leading-relaxed text-[#2b1a0b]">
          {event.description}
        </div>

        <div className="flex flex-col gap-2.5">
          {event.choices.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectChoice(c.id)}
              className={`cursor-pointer rounded-lg border-2 px-4 py-3 text-left transition-transform hover:-translate-y-0.5 ${
                c.isCombat
                  ? "border-[#8f221e] bg-gradient-to-b from-[#f7d9d4] to-[#e3aba2] shadow-[0_3px_0_#661411] hover:brightness-105"
                  : "border-[#8c6419] bg-gradient-to-b from-[#fff5dc] to-[#e5cc99] shadow-[0_3px_0_#8a621c] hover:border-[#a82824]"
              }`}
            >
              <div className="mb-0.5 flex items-center gap-1.5 text-sm font-extrabold text-[#2c1d0f]">
                {c.isCombat && <Flame className="h-4 w-4 text-[#8f221e]" />}
                <span>{c.label}</span>
              </div>
              <div className="text-xs text-[#4f3720]">{c.hint}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
