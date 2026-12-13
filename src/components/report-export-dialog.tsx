import { useMemo, useState } from "react";
import {
  exportSeasonReportCsv,
  exportSeasonReportDocx,
  exportSeasonReportPdf,
  type ExportSections,
  type SeasonReportPayload,
} from "@/lib/export-report";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  GitBranch,
  SlidersHorizontal,
  Table2,
  Trophy,
} from "lucide-react";

interface ReportExportDialogProps {
  buildPayload: () => SeasonReportPayload;
  buttonLabel?: string;
  buttonVariant?: "default" | "outline" | "secondary" | "ghost";
  buttonSize?: "default" | "sm" | "lg";
}

export function ReportExportDialog({
  buildPayload,
  buttonLabel = "Hasabat eksporty",
  buttonVariant = "outline",
  buttonSize = "sm",
}: ReportExportDialogProps) {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "docx" | "csv" | null>(null);
  const [sections, setSections] = useState<ExportSections>({
    standings: true,
    bracket: true,
    analytics: true,
    matches: true,
  });

  const previewPayload = useMemo(() => (open ? buildPayload() : null), [open, buildPayload]);

  const anySelected =
    sections.standings || sections.bracket || sections.analytics || sections.matches;

  async function runExport(format: "pdf" | "docx" | "csv") {
    if (!anySelected) {
      toast.error("Eksport etmek üçin iň azyndan bir bölümi saýlaň");
      return;
    }
    setExporting(format);
    try {
      const payload: SeasonReportPayload = {
        ...buildPayload(),
        sections,
      };
      if (format === "pdf") {
        await exportSeasonReportPdf(payload);
        toast.success("PDF hasabaty taýýarlandy");
      } else if (format === "docx") {
        await exportSeasonReportDocx(payload);
        toast.success("DOCX hasabaty taýýarlandy");
      } else {
        exportSeasonReportCsv(payload);
        toast.success("CSV (UTF-8 Excel) hasabaty taýýarlandy");
      }
      setOpen(false);
    } catch (err: any) {
      toast.error(err?.message || "Hasabat eksport edilende ýalňyşlyk ýüze çykdy");
    } finally {
      setExporting(null);
    }
  }

  const toggleSection = (key: keyof ExportSections, checked: boolean) => {
    setSections((prev) => ({ ...prev, [key]: checked }));
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={buttonVariant} size={buttonSize} className="gap-1.5 whitespace-nowrap">
          <SlidersHorizontal className="size-3.5 text-primary" />
          {buttonLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Trophy className="size-5 text-primary" />
            Formatirlenen Hasabat Eksporty
          </DialogTitle>
          <DialogDescription>
            {previewPayload
              ? `${previewPayload.sportLabel} · Möwsüm: ${previewPayload.season}`
              : "Turnir tablisasy, pleý-off netijeleri we bombardir analitikasyny eksport ediň."}
          </DialogDescription>
        </DialogHeader>

        {previewPayload && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-lg border bg-primary/[0.04] border-primary/20 p-2.5">
                <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Table2 className="size-3 text-primary" /> Tablisa
                </div>
                <div className="text-base font-bold tabular-nums mt-0.5">
                  {previewPayload.standings.length} topar
                </div>
              </div>
              <div className="rounded-lg border bg-primary/[0.04] border-primary/20 p-2.5">
                <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <GitBranch className="size-3 text-primary" /> Pleý-off
                </div>
                <div className="text-base font-bold tabular-nums mt-0.5">
                  {previewPayload.bracket?.matches.length ?? 0} oýun
                </div>
              </div>
              <div className="rounded-lg border bg-primary/[0.04] border-primary/20 p-2.5">
                <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <BarChart3 className="size-3 text-primary" /> Bombardir
                </div>
                <div className="text-base font-bold tabular-nums mt-0.5">
                  {previewPayload.topScorers?.length ?? 0} oýunçy
                </div>
              </div>
              <div className="rounded-lg border bg-primary/[0.04] border-primary/20 p-2.5">
                <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Trophy className="size-3 text-primary" /> Oýunlar
                </div>
                <div className="text-base font-bold tabular-nums mt-0.5">
                  {previewPayload.matches.length} sany
                </div>
              </div>
            </div>

            <div className="rounded-xl border p-3.5 space-y-3 bg-card">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Hasabata goşuljak bölümler
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <Checkbox
                  checked={sections.standings}
                  onCheckedChange={(c) => toggleSection("standings", c === true)}
                  className="mt-0.5"
                />
                <div className="space-y-0.5">
                  <Label className="cursor-pointer font-medium">
                    Turnir tablisasy we baýrakly orunlar
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Komanda utuklary, F:G hasaplary, tapawut, ýeňiş göterimi we reýtingler.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <Checkbox
                  checked={sections.bracket}
                  onCheckedChange={(c) => toggleSection("bracket", c === true)}
                  className="mt-0.5"
                />
                <div className="space-y-0.5">
                  <Label className="cursor-pointer font-medium">
                    Pleý-off shemasynyň netijeleri
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Çärýek final, ýarym final, final duşuşyklary, çempion we finalçy.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <Checkbox
                  checked={sections.analytics}
                  onCheckedChange={(c) => toggleSection("analytics", c === true)}
                  className="mt-0.5"
                />
                <div className="space-y-0.5">
                  <Label className="cursor-pointer font-medium">
                    Bombardirler, MVP we gol/set analitikasy
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Iň netijeli bombardirler, hüjüm/gorag liderleri, möwsüm baýraklary we MVP sanawy.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <Checkbox
                  checked={sections.matches}
                  onCheckedChange={(c) => toggleSection("matches", c === true)}
                  className="mt-0.5"
                />
                <div className="space-y-0.5">
                  <Label className="cursor-pointer font-medium">
                    Oýun netijeleri we oýunçy pozisiýalary
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Her duşuşygyň senesi, hasaby, oýnuň MVP-si we meýdança düzümleri.
                  </p>
                </div>
              </label>
            </div>
          </div>
        )}

        <DialogFooter className="flex-col sm:flex-row gap-2 sm:justify-between pt-2">
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={exporting !== null}>
            Ýap
          </Button>
          <div className="flex flex-wrap items-center gap-2 justify-end">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              disabled={exporting !== null || !anySelected}
              onClick={() => void runExport("csv")}
            >
              <FileSpreadsheet className="size-3.5 text-emerald-600" />
              {exporting === "csv" ? "CSV..." : "CSV (Excel)"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              disabled={exporting !== null || !anySelected}
              onClick={() => void runExport("docx")}
            >
              <FileText className="size-3.5 text-primary" />
              {exporting === "docx" ? "DOCX..." : "DOCX (Word)"}
            </Button>
            <Button
              size="sm"
              className="gap-1.5"
              disabled={exporting !== null || !anySelected}
              onClick={() => void runExport("pdf")}
            >
              <Download className="size-3.5" />
              {exporting === "pdf" ? "PDF..." : "PDF (Wektor)"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
