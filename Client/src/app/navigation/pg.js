import { BuildingOfficeIcon, HomeModernIcon } from '@heroicons/react/24/outline';
import ApplicationsIcon from 'assets/dualicons/applications.svg?react'
import { NAV_TYPE_ROOT, NAV_TYPE_ITEM } from 'constants/app.constant'

const ROOT_PG = '/pg'

const path = (root, item) => `${root}${item}`;

export const pg = {
    id: 'property-management',
    type: NAV_TYPE_ROOT,
    path: '/pg',
    title: 'Property Management',
    transKey: 'nav.propertyManagement.propertyManagement',
    Icon: ApplicationsIcon,
    childs: [
        {
            id: 'pg.list',
            path: path(ROOT_PG, ''),
            type: NAV_TYPE_ITEM,
            title: 'All PGs',
            transKey: 'nav.pg.list',
            Icon: BuildingOfficeIcon,
        },
        {
            id: 'rooms.list',
            path: '/rooms',
            type: NAV_TYPE_ITEM,
            title: 'All Rooms',
            transKey: 'nav.rooms.list',
            Icon: HomeModernIcon,
        },
    ]
}



