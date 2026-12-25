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
]

export { baseNavigation } from './baseNavigation'
