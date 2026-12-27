import { ProductStatus, TaxCategory } from "@nakamise/contracts/catalog/v1/catalog_service";
import { Carrier } from "@nakamise/contracts/fulfillment/v1/fulfillment_service";
import { MovementKind } from "@nakamise/contracts/inventory/v1/inventory_service";
import { CanceledBy, ReturnReason, ReturnStatus, type SellerOrder, SellerOrderStatus } from "@nakamise/contracts/order/v1/order_service";
import { SettlementStatus } from "@nakamise/contracts/settlement/v1/settlement_service";
import type { Label } from "./shared/ui.tsx";

export const productLabels: Record<ProductStatus, Label> = {
  [ProductStatus.UNSPECIFIED]: { text: "不明", tone: "off" },
  [ProductStatus.DRAFT]: { text: "下書き", tone: "off" },
  [ProductStatus.IN_REVIEW]: { text: "審査中", tone: "wait" },
  [ProductStatus.PUBLISHED]: { text: "公開中", tone: "good" },
  [ProductStatus.STOPPED]: { text: "運営が停止", tone: "bad" },
  [ProductStatus.ARCHIVED]: { text: "販売終了", tone: "off" },
};

export const taxLabels: Record<TaxCategory, string> = {
  [TaxCategory.UNSPECIFIED]: "",
  [TaxCategory.STANDARD]: "標準税率（10%）",
  [TaxCategory.REDUCED]: "軽減税率（8%）",
};

export const movementLabels: Record<MovementKind, string> = {
  [MovementKind.UNSPECIFIED]: "",
  [MovementKind.RECEIVED]: "入荷",
  [MovementKind.COUNTED]: "棚卸",
  [MovementKind.RESERVED]: "注文のために確保",
  [MovementKind.RELEASED]: "確保を戻した",
  [MovementKind.EXPIRED]: "支払いがなく、確保を戻した",
  [MovementKind.SHIPPED]: "発送",
  [MovementKind.RETURNED]: "返品",
};

export function orderLabel(o: SellerOrder): Label {
  switch (o.status) {
    case SellerOrderStatus.PREPARING: return { text: "発送の準備中", tone: "wait" };
    case SellerOrderStatus.SHIPPED: return { text: "発送済み", tone: "good" };
    case SellerOrderStatus.DELIVERED: return { text: "配達済み", tone: "good" };
    case SellerOrderStatus.CANCELED: break;
    default: return { text: "発送待ち", tone: "wait" };
  }
  return { text: { [CanceledBy.BUYER]: "お客さまが取消", [CanceledBy.SHOP]: "店舗が取消", [CanceledBy.STAFF]: "運営が取消", [CanceledBy.UNSPECIFIED]: "取消" }[o.canceledBy], tone: "off" };
}

/** カードで支払われた額。店舗の売上のうち、モールのクーポンとポイントの分を除く。 */
export const chargedYen = (o: SellerOrder) => o.totalYen - o.mallDiscountYen - o.points;

export const carrierLabels: Record<Carrier, string> = {
  [Carrier.UNSPECIFIED]: "",
  [Carrier.YAMATO]: "ヤマト運輸",
  [Carrier.SAGAWA]: "佐川急便",
  [Carrier.JAPAN_POST]: "日本郵便",
  [Carrier.OTHER]: "そのほか",
};

export const returnLabels: Record<ReturnStatus, Label> = {
  [ReturnStatus.UNSPECIFIED]: { text: "不明", tone: "off" },
  [ReturnStatus.REQUESTED]: { text: "返事待ち", tone: "wait" },
  [ReturnStatus.APPROVED]: { text: "商品の到着待ち", tone: "wait" },
  [ReturnStatus.REJECTED]: { text: "断りました", tone: "off" },
  [ReturnStatus.REFUNDING]: { text: "返金の手続き中", tone: "wait" },
  [ReturnStatus.REFUNDED]: { text: "返金済み", tone: "good" },
  [ReturnStatus.NOT_ACCEPTED]: { text: "受け入れなし", tone: "off" },
};

export const reasonLabels: Record<ReturnReason, string> = {
  [ReturnReason.UNSPECIFIED]: "",
  [ReturnReason.DEFECTIVE]: "壊れている、または汚れている",
  [ReturnReason.WRONG_ITEM]: "注文と違う商品が届いた",
  [ReturnReason.CHANGED_MIND]: "お客さまの都合",
};

export const settlementLabels: Record<SettlementStatus, Label> = {
  [SettlementStatus.UNSPECIFIED]: { text: "不明", tone: "off" },
  [SettlementStatus.CLOSED]: { text: "運営が確認中", tone: "wait" },
  [SettlementStatus.PAYING]: { text: "送金中", tone: "wait" },
  [SettlementStatus.PAID]: { text: "支払い済み", tone: "good" },
  [SettlementStatus.FAILED]: { text: "送金できず、運営が対応中", tone: "bad" },
  [SettlementStatus.CARRIED_OVER]: { text: "支払いなし", tone: "off" },
};
