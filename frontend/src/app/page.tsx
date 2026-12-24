import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Bell,
  Milk,
  Package,
  ScanLine,
  Wallet,
  Wheat,
  SprayCan,
} from "lucide-react";

const products = [
  {
    name: "Сүү",
    days: "2 хоног",
    icon: Milk,
    progress: 25,
    color: "#F5AD83",
  },
  {
    name: "Будаа",
    days: "8 хоног",
    icon: Wheat,
    progress: 70,
    color: "#BCA9ED",
  },
  {
    name: "Ахуйн хэрэглээ",
    days: "12 хоног",
    icon: SprayCan,
    progress: 85,
    color: "#BCA9ED",
  },
];

const features = [
  { icon: Package, label: "Нөөцийн хяналт" },
  { icon: Bell, label: "Ухаалаг сануулга" },
  { icon: ScanLine, label: "Баримт уншуулах" },
  { icon: Wallet, label: "Төсөв төлөвлөх" },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-[#F6F3FA] text-[#29243D]">
      <div className="max-w-7xl mx-auto px-6 lg:px-12">

        {/* Header */}
        <header className="flex items-center justify-between py-6">
          <Image
            src="/logo.png"
            alt="AHUI"
            width={90}
            height={90}
            className="rounded-2xl"
            priority
          />

        </header>

        {/* Hero */}
        <section className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center py-10 lg:py-20">

          <div>
            <div className="inline-flex items-center gap-2 bg-[#EDE5FA] text-[#7964A8] px-4 py-2 rounded-full text-xs font-semibold mb-7">
              <span className="w-2 h-2 rounded-full bg-[#F3A477]" />
              Таны өдөр тутмын туслах
            </div>

            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight leading-[1.12]">
              Гэртээ
              <br />
              санаа амар.
              <br />
              <span className="text-[#9079CA]">
                Өдөр бүр ухаалаг.
              </span>
            </h1>

            <p className="mt-7 text-[#797285] text-base sm:text-lg leading-relaxed max-w-md">
              Нөөцөө хянаж, хэрэглээгээ төлөвлөж,
              өрхийн төсвөө хэмнээрэй. AHUI танд
              хэрэгтэй зүйлсийг цаг тухайд нь сануулна.
            </p>

            <div className="flex flex-wrap gap-3 mt-8">
              <Link
                href="/register"
                className="flex items-center justify-center gap-3 bg-[#29243D] text-white px-8 py-4 rounded-2xl font-semibold hover:bg-[#443957] transition"
              >
                Эхлэх
                <ArrowRight size={19} />
              </Link>

            </div>

            <div className="grid grid-cols-2 gap-4 mt-10">
              {features.map(({ icon: Icon, label }) => (
                <div
                  key={label}
                  className="flex items-center gap-3"
                >
                  <div className="bg-white p-3 rounded-xl text-[#8C75BF]">
                    <Icon size={20} />
                  </div>

                  <span className="text-sm font-medium">
                    {label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Demo preview */}
          <div className="bg-[#29243D] rounded-[36px] p-6 sm:p-8 text-white shadow-xl">

            <div className="flex justify-between items-center">
              <div>
                <p className="text-sm text-[#C6BBD9]">
                  Өрхийн ухаалаг туслах
                </p>
                <h2 className="text-2xl font-bold mt-1">
                  Таны өрх
                </h2>
              </div>

              <span className="text-xs bg-white/10 px-3 py-2 rounded-full">
                Demo
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-6">
              <div className="bg-white/10 rounded-2xl p-4">
                <Wallet size={22} color="#C9B7F4" />

                <p className="text-xs text-[#C6BBD9] mt-4">
                  Үлдсэн төсөв
                </p>

                <h3 className="text-xl font-bold mt-2">
                  1,276,500 ₮
                </h3>
              </div>

              <div className="bg-white/10 rounded-2xl p-4">
                <Bell size={22} color="#F5AD83" />

                <p className="text-xs text-[#C6BBD9] mt-4">
                  Сануулга
                </p>

                <h3 className="text-xl font-bold mt-2 text-[#F5AD83]">
                  4 бүтээгдэхүүн
                </h3>
              </div>
            </div>

            <h3 className="font-semibold mt-8 mb-4">
              Хэрэглээний таамаглал
            </h3>

            <div className="space-y-3">
              {products.map((product) => {
                const Icon = product.icon;

                return (
                  <div
                    key={product.name}
                    className="bg-white/[0.07] rounded-2xl p-4"
                  >
                    <div className="flex items-center gap-3">
                      <div className="bg-white/10 p-3 rounded-xl">
                        <Icon size={20} />
                      </div>

                      <span className="font-medium text-sm">
                        {product.name}
                      </span>

                      <span
                        className="ml-auto text-sm font-semibold"
                        style={{ color: product.color }}
                      >
                        {product.days}
                      </span>
                    </div>

                    <div className="h-1.5 bg-white/10 rounded-full mt-4 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${product.progress}%`,
                          backgroundColor: product.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-[#C6BBD9] text-center mt-6">
              Аппын боломжийг харуулсан жишээ мэдээлэл
            </p>
          </div>
        </section>

        <footer className="border-t border-[#E4DDEC] py-6 text-center text-xs text-[#91899E]">
          © 2026 AHUI — Smart living, better everyday.
        </footer>

      </div>
    </main>
  );
}
