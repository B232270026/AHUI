"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import {
  Brain,
  Search,
  BarChart3,
  Database,
  ArrowLeft,
  Loader2,
  Package,
  Info,
} from "lucide-react";

import api from "@/lib/api";
import BottomNav from "@/components/BottomNav";

import CompleteJourneyCard from "@/components/CompleteJourneyCard";

import { toast } from "sonner";

interface CatalogProduct {
  product_id: number;
  product_name: string;
  department: string;
}

interface Analysis {
  product: CatalogProduct;
  order_number: number;
  result: {
    prediction: number;
    reorder_probability: number;
    percentage: number;
    model: string;
    label: string;
  };
}

interface Metrics {
  model: string;
  dataset_rows: number;
  test_samples: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1_score: number;
  roc_auc: number;
}

interface RegressionMetric {
  model: string;
  MAE_days: number;
  RMSE_days: number;
  R2: number;
}

interface RepurchaseMetrics {
  dataset: string;
  users: number;
  orders: number;
  product_rows: number;
  train_rows: number;
  test_rows: number;
  features: string[];
  metrics: RegressionMetric[];
  best_by_test_MAE: string;
}

interface RepurchaseResult {
  model: string;
  dataset: string;
  prediction_type: string;
  predicted_days: number;
}

const exampleFeatures = {
  prior_mean: "8",
  prior_last: "7",
  prior_std: "2",
  prior_gap_count: "4",
  shopping_mean: "5",
  basket_mean: "12",
  order_number: "15",
  aisle_id: "84",
  department_id: "16",
};

type FeatureKey = keyof typeof exampleFeatures;

const featureFields: {
  key: FeatureKey;
  label: string;
  min: number;
  integer?: boolean;
  positive?: boolean;
}[] = [
  { key: "prior_mean", label: "Өмнөх давтан авалтын дундаж (хоног)", min: 0 },
  { key: "prior_last", label: "Сүүлийн давтан авалтын зай (хоног)", min: 0 },
  { key: "prior_std", label: "Хугацааны стандарт хазайлт (хоног)", min: 0 },
  { key: "prior_gap_count", label: "Өмнөх хугацааны бүртгэлийн тоо", min: 1, integer: true },
  { key: "shopping_mean", label: "Дэлгүүр орох дундаж зай (хоног)", min: 0 },
  { key: "basket_mean", label: "Нэг захиалгын дундаж бүтээгдэхүүний тоо", min: 0, positive: true },
  { key: "order_number", label: "Захиалгын дараалал", min: 2, integer: true },
  { key: "aisle_id", label: "Instacart aisle ID", min: 1, integer: true },
  { key: "department_id", label: "Instacart department ID", min: 1, integer: true },
];

export default function AnalyticsPage() {
  const router = useRouter();
  const [cp2Metrics, setCp2Metrics] = useState<RepurchaseMetrics | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [metricsError, setMetricsError] = useState(false);
  const [features, setFeatures] = useState(exampleFeatures);
  const [repurchase, setRepurchase] = useState<RepurchaseResult | null>(null);
  const [predicting, setPredicting] = useState(false);
  const [predictionError, setPredictionError] = useState(false);

  const loadRepurchaseMetrics = useCallback(async () => {
    setMetricsLoading(true);
    setMetricsError(false);
    try {
      const response = await api.get("/ml/repurchase/metrics");
      setCp2Metrics(response.data);
    } catch {
      setMetricsError(true);
    } finally {
      setMetricsLoading(false);
    }
  }, []);

  async function runRepurchase(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (predicting) return;
    const values = Object.fromEntries(
      featureFields.map(({ key }) => [key, Number(features[key])])
    ) as Record<FeatureKey, number>;

    if (featureFields.some(({ key, min, integer, positive }) =>
      !features[key].trim() || !Number.isFinite(values[key]) ||
      values[key] < min || (integer && !Number.isInteger(values[key])) ||
      (positive && values[key] <= 0)
    )) {
      toast.error("Бүх талбарын утгыг шалгана уу");
      return;
    }

    setPredicting(true);
    setRepurchase(null);
    setPredictionError(false);
    try {
      const response = await api.post("/ml/repurchase", values);
      setRepurchase(response.data);
      toast.success("Шинэ ML таамаглал бэлэн боллоо");
    } catch {
      setPredictionError(true);
      toast.error("Таамаглал авахад алдаа гарлаа");
    } finally {
      setPredicting(false);
    }
  }

  const comparison = [...(cp2Metrics?.metrics ?? [])].sort(
    (a, b) => a.MAE_days - b.MAE_days
  );
  const rf = comparison.find((item) => item.model === "Random Forest");
  const baseline = comparison.find((item) => item.model === "Historical Mean");
  const improvement = rf && baseline && baseline.MAE_days > 0
    ? (1 - rf.MAE_days / baseline.MAE_days) * 100
    : null;
  const maximumMae = Math.max(1, ...comparison.map((item) => item.MAE_days));

  const [query, setQuery] = useState("");
  const [products, setProducts] =
    useState<CatalogProduct[]>([]);

  const [selected, setSelected] =
    useState<CatalogProduct | null>(null);

  const [orderNumber, setOrderNumber] =
    useState(11);

  const [analysis, setAnalysis] =
    useState<Analysis | null>(null);

  const [metrics, setMetrics] =
    useState<Metrics | null>(null);

  const [searching, setSearching] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  useEffect(() => {
    const token =
      localStorage.getItem("access_token");

    if (!token) {
      router.replace("/login");
      return;
    }

    queueMicrotask(() => void loadRepurchaseMetrics());

    api.get("/ml/metrics")
      .then((response) => {
        setMetrics(response.data);
      })
      .catch(() => {
        toast.error("ML мэдээлэл татаж чадсангүй");
      });

    api.get("/ml/catalog", {
      params: { limit: 10 },
    })
      .then((response) => {
        setProducts(response.data);
      })
      .catch(() => {
        toast.error("Dataset татаж чадсангүй");
      });
  }, [router, loadRepurchaseMetrics]);

  async function searchProducts() {
    setSearching(true);

    try {
      const response = await api.get(
        "/ml/catalog",
        {
          params: {
            q: query,
            limit: 20,
          },
        }
      );

      setProducts(response.data);
    } catch {
      toast.error("Хайлт амжилтгүй");
    } finally {
      setSearching(false);
    }
  }

  async function analyzeProduct() {
    if (!selected) {
      toast.error("Бүтээгдэхүүн сонгоно уу");
      return;
    }

    if (
      !Number.isInteger(orderNumber) ||
      orderNumber < 3 ||
      orderNumber > 100
    ) {
      toast.error(
        "Захиалгын дугаар 3–100 хооронд байна"
      );
      return;
    }

    setLoading(true);
    setAnalysis(null);

    try {
      const response = await api.post(
        "/ml/analyze",
        {
          product_id: selected.product_id,
          order_number: orderNumber,
        }
      );

      setAnalysis(response.data);

      toast.success("ML шинжилгээ дууслаа");
    } catch {
      toast.error("Шинжилгээ хийхэд алдаа гарлаа");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="max-w-4xl mx-auto px-5 py-8 pb-36">

      <button
        onClick={() => router.push("/assistant")}
        className="flex items-center gap-2 text-sm mb-5"
      >
        <ArrowLeft size={18} />
        AI туслах
      </button>

      <header className="mb-6">

        <p className="text-xs font-bold tracking-widest text-[#7967ed]">
          AHUI MACHINE LEARNING
        </p>

        <h1 className="text-3xl font-extrabold tracking-tight mt-2">
          Худалдан авалтын шинжилгээ
        </h1>

        <p className="text-sm text-gray-500 mt-2">
          Давтан худалдан авалтын хугацааны ML туршилт
        </p>

      </header>

      <section className="bg-[#292542] text-white rounded-3xl p-6 mb-6">
        <Brain size={35} />
        <p className="text-xs font-bold tracking-widest text-[#d9d3ea] mt-4">CP2 · REGRESSION</p>
        <h2 className="text-3xl font-extrabold tracking-tight mt-2">Random Forest</h2>
        <p className="text-sm text-[#d9d3ea] mt-2">
          Instacart өгөгдөл дээр давтан худалдан авалтын хоорондох хугацааг таамаглана.
        </p>
        {cp2Metrics && (
          <div className="grid grid-cols-2 gap-4 mt-6">
            {[
              ["Хэрэглэгч", cp2Metrics.users],
              ["Захиалга", cp2Metrics.orders],
              ["Сургалтын мөр", cp2Metrics.train_rows],
              ["Тестийн мөр", cp2Metrics.test_rows],
            ].map(([label, value]) => (
              <div key={String(label)} className="bg-white/10 rounded-xl p-3">
                <p className="text-xl font-bold">{Number(value).toLocaleString()}</p>
                <p className="text-xs text-[#d9d3ea] mt-1">{label}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="bg-white rounded-3xl p-5 border border-[#eeeaf5] shadow-sm mb-6">
        <h2 className="font-bold flex items-center gap-2"><BarChart3 size={20} /> Загварын үнэлгээ</h2>
        <p className="text-xs text-gray-500 mt-2">Сүүлийн ажиглагдсан захиалгыг тусгаарласан тест. MAE бага байх тусам сайн.</p>
        {metricsLoading ? (
          <p className="text-sm flex gap-2 items-center mt-4"><Loader2 size={18} className="animate-spin" /> Ачаалж байна...</p>
        ) : metricsError ? (
          <div className="mt-4">
            <p className="text-sm text-red-600">Шинэ ML үнэлгээний мэдээлэл татаж чадсангүй.</p>
            <button className="secondary-button mt-3" onClick={loadRepurchaseMetrics}>Дахин оролдох</button>
          </div>
        ) : cp2Metrics && (
          <>
            {rf && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4">
                {[
                  ["MAE", rf.MAE_days.toFixed(2) + " хоног"],
                  ["RMSE", rf.RMSE_days.toFixed(2) + " хоног"],
                  ["R²", rf.R2.toFixed(3)],
                ].map(([label, value]) => (
                  <div key={label} className="bg-[#f5f2fc] rounded-xl p-3">
                    <p className="text-xs text-gray-500">{label}</p>
                    <p className="font-bold text-lg mt-1">{value}</p>
                  </div>
                ))}
              </div>
            )}
            <div className="space-y-4 mt-5">
              {comparison.map((item) => (
                <div key={item.model}>
                  <div className="flex justify-between items-center gap-2 text-sm mb-2">
                    <span className="font-medium">{item.model}</span>
                    <span className="font-bold">{item.MAE_days.toFixed(2)} хоног</span>
                  </div>
                  <div className="bg-gray-100 h-3 overflow-hidden rounded-full">
                    <div className={item.model === cp2Metrics.best_by_test_MAE ? "bg-[#292542] h-full rounded-full" : "bg-[#9382ef] h-full rounded-full"}
                      style={{ width: (item.MAE_days / maximumMae * 100) + "%" }} />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">RMSE: {item.RMSE_days.toFixed(2)} · R²: {item.R2.toFixed(3)}</p>
                </div>
              ))}
            </div>
            {improvement !== null && (
              <p className="text-sm font-medium bg-[#eee9ff] rounded-xl p-3 mt-5">
                Random Forest-ийн MAE нь Historical Mean-ээс {improvement.toFixed(2)}% бага.
              </p>
            )}
            <p className="text-xs text-gray-500 mt-4 leading-relaxed">
              MAE нь дундаж абсолют алдааг хоногоор илэрхийлнэ. Алдаа өндөр, R² бага тул бодит дуусах хугацаа эсвэл автомат сануулгаар шууд ашиглахгүй.
              Энэ тест дээрх харьцуулалт нь загвар сонголтын бие даасан баталгаажуулалт биш.
            </p>
          </>
        )}
      </section>

      <section className="bg-[#eee9ff] rounded-3xl p-5 mb-6">
        <h2 className="font-bold flex items-center gap-2"><Package size={20} /> Танай өрхийн бодит таамаглал</h2>
        <p className="text-sm mt-2 leading-relaxed">
          Бүтээгдэхүүний үлдэгдлээ тогтмол шинэчлэхэд AHUI тухайн өрхийн хэрэглээний түүхээр дуусах хугацааг тооцно.
          Instacart-ийн худалдан авалтын таамаглалаас тусдаа.
        </p>
        <button onClick={() => router.push("/inventory")} className="primary-button mt-4">
          Миний нөөц ба дуусах хугацаа
        </button>
      </section>

      <section className="bg-white rounded-3xl p-5 border border-[#eeeaf5] shadow-sm mb-6">
        <p className="text-xs font-bold text-[#7967ed]">ТУРШИЛТЫН ӨГӨГДӨЛ</p>
        <h2 className="font-bold mt-2">Random Forest загварыг турших</h2>
        <p className="text-sm text-gray-500 mt-2 mb-4">
          Анхны утгууд нь зохиомол API туршилтын жишээ. Эдгээр нь танай өрхийн бодит худалдан авалт, бүтээгдэхүүний дуусах хугацаа биш.
        </p>
        <form onSubmit={runRepurchase}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {featureFields.map(({ key, label, min, integer }) => (
              <label className="block text-sm" key={key}>
                {label}
                <input
                  className="auth-input mt-2"
                  type="number"
                  required
                  min={min}
                  step={integer ? 1 : "any"}
                  disabled={predicting}
                  value={features[key]}
                  onChange={(e) => {
                    setFeatures((old) => ({ ...old, [key]: e.target.value }));
                    setRepurchase(null);
                    setPredictionError(false);
                  }}
                />
              </label>
            ))}
          </div>
          <div className="flex gap-2 mt-5">
            <button type="submit" disabled={predicting} className="primary-button flex items-center justify-center gap-2 disabled:opacity-50">
              {predicting ? <Loader2 size={20} className="animate-spin" /> : <Brain size={20} />}
              {predicting ? "Тооцоолж байна..." : "Таамаглах"}
            </button>
            <button type="button" disabled={predicting} className="secondary-button" onClick={() => {
              setFeatures({ ...exampleFeatures });
              setRepurchase(null);
              setPredictionError(false);
            }}>Жишээ</button>
          </div>
        </form>
        <div aria-live="polite">
          {predictionError && <p className="text-sm text-red-600 mt-4">Таамаглал авах боломжгүй байна. Backend холболтоо шалгаарай.</p>}
          {repurchase && (
            <div className="bg-[#eee9ff] rounded-2xl p-5 mt-5 text-center">
              <p className="text-xs font-bold text-[#292542]">ДАВТАН ХУДАЛДАН АВАЛТЫН ХУГАЦАА</p>
              <p className="text-4xl font-bold mt-3 text-[#292542]">{repurchase.predicted_days.toFixed(1)} хоног</p>
              <p className="text-xs text-gray-600 mt-3">{repurchase.model} · {repurchase.dataset}</p>
              <p className="text-xs text-gray-600 mt-2">Демо таамаглал. Бүтээгдэхүүн дуусах хугацаа биш.</p>
            </div>
          )}
        </div>
      </section>

      <details className="mb-6">
        <summary className="bg-white rounded-2xl p-4 border border-[#eeeaf5] shadow-sm cursor-pointer font-medium mb-4">
          CP1: Хуучин Logistic Regression ангиллын туршилт
        </summary>
      {/* Model information */}

      <section className="bg-[#292542] text-white rounded-3xl p-6 mb-6">

        <Brain size={35} />

        <h2 className="text-xl font-bold mt-4">
          Logistic Regression
        </h2>

        <p className="text-sm text-[#d9d3ea] mt-2">
          Давтан худалдан авалтын ангилал
        </p>

        <div className="grid grid-cols-2 gap-4 mt-6">

          <div>
            <Database size={20} />

            <p className="text-xl font-bold mt-2">
              124,056
            </p>

            <p className="text-xs text-[#d9d3ea]">
              Dataset мөр
            </p>
          </div>

          <div>
            <BarChart3 size={20} />

            <p className="text-xl font-bold mt-2">
              21
            </p>

            <p className="text-xs text-[#d9d3ea]">
              Бүтээгдэхүүний ангилал
            </p>
          </div>

        </div>

      </section>

      {/* Model metrics */}

      {metrics && (
        <section className="mb-6">

          <h2 className="font-bold mb-3">
            Загварын үнэлгээ
          </h2>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">

            {[
              {
                name: "Accuracy",
                value: metrics.accuracy,
              },
              {
                name: "Precision",
                value: metrics.precision,
              },
              {
                name: "Recall",
                value: metrics.recall,
              },
              {
                name: "F1 Score",
                value: metrics.f1_score,
              },
              {
                name: "ROC AUC",
                value: metrics.roc_auc,
              },
            ].map((item) => (
              <div
                key={item.name}
                className="bg-white rounded-2xl p-4 border border-[#eeeaf5] shadow-sm"
              >

                <p className="text-xs text-gray-500">
                  {item.name}
                </p>

                <p className="text-3xl font-extrabold tracking-tight mt-2">
                  {(item.value * 100).toFixed(2)}%
                </p>

                <div className="h-2 bg-gray-100 rounded-full mt-3 overflow-hidden">

                  <div
                    className="h-full bg-[#9382ef] rounded-full"
                    style={{
                      width: `${item.value * 100}%`,
                    }}
                  />

                </div>

              </div>
            ))}

            <div className="bg-white rounded-2xl p-4 border border-[#eeeaf5] shadow-sm">

              <p className="text-xs text-gray-500">
                Test samples
              </p>

              <p className="text-3xl font-extrabold tracking-tight mt-2">
                {metrics.test_samples.toLocaleString()}
              </p>

            </div>

          </div>

        </section>
      )}

      {/* Product search */}

      <section className="bg-white rounded-3xl p-5 border border-[#eeeaf5] shadow-sm mb-6">

        <h2 className="font-bold mb-2">
          ML загвар турших
        </h2>

        <p className="text-sm text-gray-500 mb-4">
          Instacart dataset-ээс бүтээгдэхүүн сонгоно.
          Англи нэрээр хайгаарай.
        </p>

        <form
          className="flex gap-2 mb-4"
          onSubmit={(e) => {
            e.preventDefault();
            searchProducts();
          }}
        >

          <input
            className="auth-input flex-1 min-w-0"
            placeholder="Milk, apple, bread..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <button
            type="submit"
            disabled={searching}
            className="bg-[#292542] text-white rounded-xl px-4"
          >
            {searching ? (
              <Loader2
                size={20}
                className="animate-spin"
              />
            ) : (
              <Search size={20} />
            )}
          </button>

        </form>

        <div className="max-h-72 overflow-y-auto space-y-2">

          {products.length === 0 && (
            <p className="text-sm text-gray-500 p-3">
              Бүтээгдэхүүн олдсонгүй.
            </p>
          )}

          {products.map((product) => (
            <button
              key={product.product_id}
              onClick={() => {
                setSelected(product);
                setAnalysis(null);
              }}
              className={`w-full text-left rounded-xl p-3 flex gap-3 items-center ${
                selected?.product_id ===
                product.product_id
                  ? "bg-[#eee9ff] border border-[#292542]"
                  : "bg-[#f5f2fc]"
              }`}
            >

              <Package
                size={20}
                className="shrink-0"
              />

              <div>

                <p className="text-sm font-medium">
                  {product.product_name}
                </p>

                <p className="text-xs text-gray-500 mt-1">
                  {product.department} · ID:{" "}
                  {product.product_id}
                </p>

              </div>

            </button>
          ))}

        </div>

        {selected && (
          <div className="bg-[#eee9ff] rounded-xl p-4 mt-5">

            <p className="text-xs font-bold">
              СОНГОСОН БҮТЭЭГДЭХҮҮН
            </p>

            <p className="font-medium mt-2">
              {selected.product_name}
            </p>

          </div>
        )}

        <label className="block text-sm mt-5">

          Захиалгын дарааллын дугаар

          <input
            type="number"
            min={3}
            max={100}
            className="auth-input mt-2"
            value={orderNumber}
            onChange={(e) => {
              setOrderNumber(Number(e.target.value));
              setAnalysis(null);
            }}
          />

        </label>

        <p className="text-xs text-gray-500 mt-2">
          Dataset дахь хэрэглэгчийн захиалгын
          дарааллыг төлөөлөх туршилтын утга.
        </p>

        <button
          disabled={!selected || loading}
          onClick={analyzeProduct}
          className="primary-button mt-5 flex items-center justify-center gap-2 disabled:opacity-50"
        >

          {loading ? (
            <Loader2
              size={20}
              className="animate-spin"
            />
          ) : (
            <Brain size={20} />
          )}

          {loading
            ? "Шинжилж байна..."
            : "ML шинжилгээ хийх"}

        </button>

      </section>

      {/* Analysis result */}

      {analysis && (
        <section className="bg-white rounded-3xl p-6 mb-6">

          <p className="text-xs font-bold text-[#7967ed]">
            MACHINE LEARNING RESULT
          </p>

          <h2 className="font-bold text-lg mt-3">
            {analysis.product.product_name}
          </h2>

          <div className="text-center py-8">

            <p className="text-5xl font-bold text-[#292542]">
              {analysis.result.percentage}%
            </p>

            <p className="text-sm text-gray-500 mt-3">
              Давтан худалдан авалтын ангиллын
              магадлалын үнэлгээ
            </p>

            <div className="h-4 bg-gray-100 rounded-full mt-5 overflow-hidden">

              <div
                className="h-full bg-[#9382ef] rounded-full transition-all"
                style={{
                  width: `${analysis.result.percentage}%`,
                }}
              />

            </div>

          </div>

          <div className="bg-[#eee9ff] rounded-xl p-4 space-y-3">

            <p className="text-sm">
              Ангилал:{" "}
              <strong>
                {analysis.result.label}
              </strong>
            </p>

            <p className="text-sm">
              Model: {analysis.result.model}
            </p>

            <p className="text-sm">
              Product ID:{" "}
              {analysis.product.product_id}
            </p>

            <p className="text-sm">
              Department:{" "}
              {analysis.product.department}
            </p>

            <p className="text-sm">
              Order number:{" "}
              {analysis.order_number}
            </p>

          </div>

        </section>
      )}

      {/* Limitations */}

      <section className="bg-[#eee9ff] rounded-2xl p-4 flex gap-3">

        <Info size={22} className="shrink-0" />

        <div>

          <h3 className="font-bold text-sm">
            Загварын хязгаарлалт
          </h3>

          <p className="text-xs text-gray-600 mt-2 leading-relaxed">
            Энэхүү загвар нь Instacart өгөгдөл дээр
            давтан худалдан авалтыг ангилдаг.
            Монгол өрхийн ирээдүйн худалдан авалт
            болон бүтээгдэхүүн дуусах хугацааг
            шууд таамаглахгүй. Үр дүн нь
            туршилтын шинжилгээ бөгөөд бодит
            худалдан авалтыг автоматаар хийхгүй.
          </p>

        </div>

      </section>

      </details>

      <CompleteJourneyCard />

      <BottomNav />

    </main>
  );
}
