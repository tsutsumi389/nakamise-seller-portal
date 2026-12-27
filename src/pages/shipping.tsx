import { useMutation } from "@connectrpc/connect-query";
import { Carrier, FulfillmentService, type Shipment, ShipmentStatus } from "@nakamise/contracts/fulfillment/v1/fulfillment_service";
import { useState } from "react";
import { carrierLabels } from "../labels.ts";
import { dateLabel } from "../shared/format.ts";
import { Ask, Field, Problem, text } from "../shared/ui.tsx";

type Asking = "ship" | "correct" | "deliver";

/** 店舗別注文の、発送の様子と操作。 */
export function ShippingPanel({ shipment: s }: { shipment: Shipment }) {
  const [asking, setAsking] = useState<Asking>();
  const pack = useMutation(FulfillmentService.method.startPacking);
  const deliver = useMutation(FulfillmentService.method.markDelivered);
  const key = { shopId: s.shopId, sellerOrderId: s.sellerOrderId };
  const close = () => { setAsking(undefined); deliver.reset(); };
  if (s.status === ShipmentStatus.STOPPED) return null;
  const t = s.tracking;
  return (
    <section className="panel stack">
      <h2>発送</h2>
      {s.status === ShipmentStatus.WAITING && (
        <>
          <p>準備を始めると、お客さまは注文を取り消せなくなります。</p>
          <div className="actions">
            <button className="button" disabled={pack.isPending} onClick={() => pack.mutate(key)}>発送の準備を始める</button>
            <button className="button quiet" onClick={() => setAsking("ship")}>発送を登録する</button>
          </div>
        </>
      )}
      {s.status === ShipmentStatus.PACKING && (
        <>
          <p>発送の準備中です。荷物を渡したら、運送会社と送り状の番号を登録してください。お客さまにメールで知らせます。</p>
          <div className="actions"><button className="button" onClick={() => setAsking("ship")}>発送を登録する</button></div>
        </>
      )}
      {t && (
        <dl className="pairs">
          <div><dt>運送会社</dt><dd>{carrierLabels[t.carrier]}</dd></div>
          <div><dt>送り状の番号</dt><dd>{t.url ? <a href={t.url} target="_blank" rel="noreferrer">{t.number}</a> : t.number || "追跡なし"}</dd></div>
          <div><dt>発送した日時</dt><dd>{dateLabel(s.shippedAt)}</dd></div>
          {s.deliveredAt && <div><dt>配達の完了</dt><dd>{dateLabel(s.deliveredAt)}</dd></div>}
        </dl>
      )}
      {s.status === ShipmentStatus.SHIPPED && (
        <div className="actions">
          <button className="button quiet" onClick={() => setAsking("deliver")}>配達済みにする</button>
          <button className="button quiet" onClick={() => setAsking("correct")}>送り状を直す</button>
        </div>
      )}
      <Problem error={pack.error} />
      {(asking === "ship" || asking === "correct") && <TrackingForm shipment={s} kind={asking} onClose={close} />}
      {asking === "deliver" && (
        <Ask title="配達済みにしますか？" action="配達済みにする" pending={deliver.isPending} error={deliver.error} onClose={close} onSubmit={() => deliver.mutate(key, { onSuccess: close })}>
          <p>お客さまが返品を申し込めるのは、配達から14日までです。登録しなくても、発送から7日で配達済みになります。</p>
        </Ask>
      )}
    </section>
  );
}

const carriers = [Carrier.YAMATO, Carrier.SAGAWA, Carrier.JAPAN_POST, Carrier.OTHER];

function TrackingForm({ shipment: s, kind, onClose }: { shipment: Shipment; kind: "ship" | "correct"; onClose: () => void }) {
  const ship = useMutation(FulfillmentService.method.shipShipment);
  const correct = useMutation(FulfillmentService.method.correctTracking);
  const active = kind === "ship" ? ship : correct;
  const submit = (f: FormData) => active.mutate(
    { shopId: s.shopId, sellerOrderId: s.sellerOrderId, carrier: Number(text(f, "carrier")), trackingNumber: text(f, "number") },
    { onSuccess: onClose },
  );
  return (
    <Ask title={kind === "ship" ? "発送を登録する" : "送り状を直す"} action={kind === "ship" ? "発送したことを知らせる" : "保存する"} pending={active.isPending} error={active.error} onClose={onClose} onSubmit={submit}>
      {kind === "ship" && <p>お客さまに発送のメールを送ります。発送した後は、注文を取り消せません。</p>}
      <Field label="運送会社">
        {(p) => <select {...p} name="carrier" defaultValue={s.tracking?.carrier}>{carriers.map((c) => <option key={c} value={c}>{carrierLabels[c]}</option>)}</select>}
      </Field>
      <Field label="送り状の番号" hint="追跡がなければ空欄">{(p) => <input {...p} name="number" maxLength={40} autoComplete="off" defaultValue={s.tracking?.number} />}</Field>
    </Ask>
  );
}
