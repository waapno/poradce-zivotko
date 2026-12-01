import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fmt } from "@/lib/insurance-calc";

interface Props {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  suffix?: string;
}

export function NumberField({ label, value, onChange, min, max, step, suffix = "Kč" }: Props) {
  const id = label.replace(/\W+/g, "-");
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <Label htmlFor={id} className="min-w-0 text-sm font-medium">{label}</Label>
        <div className="flex shrink-0 items-center gap-1.5">
          <Input
            id={id}
            type="text"
            inputMode="numeric"
            className="h-8 w-32 text-right tabular-nums"
            value={fmt(value)}
            min={min}
            onChange={(e) => {
              const parsed = Number(e.target.value.replace(/\D/g, "")) || 0;
              onChange(Math.max(0, parsed));
            }}
          />
          <span className="w-10 text-xs text-muted-foreground">{suffix}</span>
        </div>
      </div>
      <Slider value={[Math.min(value, max)]} min={min} max={max} step={step} onValueChange={(v) => onChange(v[0] ?? min)} aria-label={label} />
    </div>
  );
}
