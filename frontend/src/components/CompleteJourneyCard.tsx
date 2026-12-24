
"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api";

interface Prediction {
  product_id: string;
  product_name: string;
  purchase_count: number;
  prediction_status: string;
  prediction_method: string | null;
  predicted_gap_days: number | null;
  days_until_repurchase: number | null;
  estimated_next_purchase_date: string | null;
}

export default function CompleteJourneyCard() {
  const [predictions, setPredictions] =
    useState<Prediction[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const householdId =
      localStorage.getItem("household_id");

    const controller = new AbortController();

    if (!householdId) {
      setLoading(false);
      return;
    }

    api.get("/ml/complete-journey/household", {
      params: {
        household_id: householdId,
      },
      signal: controller.signal,
    })
      .then((response) => {
        setPredictions(
          response.data.predictions ?? []
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, []);

  return (
    <section className="rounded-3xl border bg-white p-6 my-6">
      <p className="text-sm font-semibold text-emerald-700">
        AI PREDICTION
      </p>

      <h2 className="text-xl font-bold mt-2">
        Дахин худалдан авах таамаглал
      </h2>

      <p className="text-sm text-gray-500 mt-2">
        Complete Journey V3 болон өрхийн
        худалдан авалтын түүхэнд суурилсан тооцоо.
      </p>

      {loading && <p>Тооцоолж байна...</p>}

      {error && (
        <p className="text-red-600 mt-4">
          Таамаглал татахад алдаа гарлаа.
        </p>
      )}

      {!loading && !error && predictions.length === 0 && (
        <p className="mt-4 text-gray-500">
          Худалдан авалтын мэдээлэл байхгүй байна.
        </p>
      )}

      <div className="space-y-3 mt-5">
        {predictions.map((product) => (
          <div
            key={product.product_id}
            className="rounded-xl bg-gray-50 p-4"
          >
            <h3 className="font-semibold">
              {product.product_name}
            </h3>

            {product.prediction_status === "estimated"
              ? (
                <>
                  <p className="text-2xl font-bold text-emerald-700 mt-2">
                    {product.days_until_repurchase} хоног
                  </p>

                  <p className="text-sm text-gray-500">
                    {product.prediction_method ===
                    "complete_journey_v3_full"
                      ? "Random Forest V3"
                      : "Historical Median"}
                  </p>
                </>
              )
              : (
                <p className="text-sm text-gray-500">
                  Худалдан авалтын түүх хангалтгүй.
                </p>
              )}

            <p className="text-xs mt-2">
              Бүртгэгдсэн худалдан авалтын өдөр:
              {" "}{product.purchase_count}
            </p>
          </div>
        ))}
      </div>

      <p className="text-xs text-gray-500 mt-5">
        Энэ нь дахин худалдан авах хугацааны
        таамаглал бөгөөд бодит нөөц дуусах
        хугацаатай адилгүй.
      </p>
    </section>
  );
}
