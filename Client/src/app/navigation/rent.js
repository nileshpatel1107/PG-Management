import { BanknotesIcon, ReceiptPercentIcon } from "@heroicons/react/24/outline";
import { NAV_TYPE_ITEM, NAV_TYPE_ROOT } from "constants/app.constant";

export const rent = {
  id: "rent",
  path: "/rent",
  type: NAV_TYPE_ROOT,
  title: "Rent",
  Icon: BanknotesIcon,
  childs: [
    {
      id: "rent.collection",
      path: "/rent",
      type: NAV_TYPE_ITEM,
      title: "Rent collection",
      Icon: ReceiptPercentIcon,
    },
  ],
};
