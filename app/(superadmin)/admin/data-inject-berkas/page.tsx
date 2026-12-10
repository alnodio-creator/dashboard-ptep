import InjectBerkas from "./_components/inject-berkas";

export const metadata = {
  title: "Inject Data Berkas",
  description: "Inject titik sampel survey dari Excel ke berkas SIPENTA",
};

export default function DataInjectBerkasPage() {
  return (
    <div className="flex-1 w-full h-full p-4 md:p-6 overflow-y-auto">
      <InjectBerkas />
    </div>
  );
}
