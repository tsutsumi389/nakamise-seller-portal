import { ProductStatus, TaxCategory } from "@nakamise/contracts/catalog/v1/catalog_service";
import { MovementKind } from "@nakamise/contracts/inventory/v1/inventory_service";
import { CanceledBy, type SellerOrder, SellerOrderStatus } from "@nakamise/contracts/order/v1/order_service";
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
};

export function orderLabel(o: SellerOrder): Label {
  if (o.status !== SellerOrderStatus.CANCELED) return { text: "発送待ち", tone: "wait" };
  return { text: { [CanceledBy.BUYER]: "お客さまが取消", [CanceledBy.SHOP]: "店舗が取消", [CanceledBy.STAFF]: "運営が取消", [CanceledBy.UNSPECIFIED]: "取消" }[o.canceledBy], tone: "off" };
}
