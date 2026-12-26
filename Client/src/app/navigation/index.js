import { TrashIcon } from "@heroicons/react/24/outline";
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
    complaints,
    {
        id: "recycle-bin", type: NAV_TYPE_ROOT, path: "/recycle-bin", title: "Recycle bin", Icon: TrashIcon,
        childs: [{ id: "recycle-bin.list", type: NAV_TYPE_ITEM, path: "/recycle-bin", title: "Recycle bin", Icon: TrashIcon }],
    },
]

export { baseNavigation } from './baseNavigation'
