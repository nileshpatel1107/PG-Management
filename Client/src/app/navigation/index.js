import { BriefcaseIcon, KeyIcon, WalletIcon, ChartBarIcon, TrashIcon } from "@heroicons/react/24/outline";
import { NAV_TYPE_ITEM, NAV_TYPE_ROOT } from "constants/app.constant";
import { rent } from "./rent";
import { dashboards } from "./dashboards";
import { users } from "./users";
import { pg } from "./pg";
import { complaints } from "./complaints";

export const navigation = [
    dashboards,
    users,
    pg,
    rent,
    {
        id: "settlements", type: NAV_TYPE_ROOT, path: "/settlements", title: "Deposits", Icon: KeyIcon,
        childs: [{ id: "settlements.list", type: NAV_TYPE_ITEM, path: "/settlements", title: "Deposits & checkout", Icon: KeyIcon }],
    },
    {
        id: "payroll", type: NAV_TYPE_ROOT, path: "/payroll", title: "Payroll", Icon: BriefcaseIcon,
        childs: [{ id: "payroll.staff", type: NAV_TYPE_ITEM, path: "/payroll", title: "Pay & attendance", Icon: BriefcaseIcon }],
    },
    {
        id: "finance", type: NAV_TYPE_ROOT, path: "/finance", title: "Finance", Icon: WalletIcon,
        childs: [{ id: "finance.overview", type: NAV_TYPE_ITEM, path: "/finance", title: "Expenses & profit", Icon: WalletIcon }],
    },
    {
        id: "reports", type: NAV_TYPE_ROOT, path: "/reports", title: "Reports", Icon: ChartBarIcon,
        childs: [{ id: "reports.monthly", type: NAV_TYPE_ITEM, path: "/reports", title: "Monthly reports", Icon: ChartBarIcon }],
    },
    complaints,
    {
        id: "recycle-bin", type: NAV_TYPE_ROOT, path: "/recycle-bin", title: "Recycle bin", Icon: TrashIcon,
        childs: [{ id: "recycle-bin.list", type: NAV_TYPE_ITEM, path: "/recycle-bin", title: "Recycle bin", Icon: TrashIcon }],
    },
]

export { baseNavigation } from './baseNavigation'
