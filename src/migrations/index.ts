import * as migration_20261023_160055_initial from './20261023_160055_initial';
import * as migration_20261023_164011_blob_storage_fields from './20261023_164011_blob_storage_fields';
import * as migration_20261023_180406_feasts_calendar from './20261023_180406_feasts_calendar';
import * as migration_20261023_182725_homilies_and_auto_updates from './20261023_182725_homilies_and_auto_updates';
import * as migration_20261024_221910_spam_protection from './20261024_221910_spam_protection';
import * as migration_20261025_190000_christ_the_king_procession from './20261025_190000_christ_the_king_procession';
import * as migration_20261025_210000_christ_the_king_photos from './20261025_210000_christ_the_king_photos';
import * as migration_20261104_084815_notice_until from './20261104_084815_notice_until';
import * as migration_20261104_090000_november_notices_all_saints from './20261104_090000_november_notices_all_saints';
import * as migration_20261105_191143_announcement_banner from './20261105_191143_announcement_banner';
import * as migration_20261105_192000_christmas_market_banner from './20261105_192000_christmas_market_banner';
import * as migration_20261105_193000_notices_6_16_november from './20261105_193000_notices_6_16_november';
import * as migration_20261105_200000_christmas_market_copy from './20261105_200000_christmas_market_copy';
import * as migration_20261105_210000_parish_fete_photo from './20261105_210000_parish_fete_photo';
import * as migration_20261106_080935_phone_default from './20261106_080935_phone_default';
import * as migration_20261113_090000_notices_13_23_november from './20261113_090000_notices_13_23_november';
import * as migration_20261119_090000_notices_retreat from './20261119_090000_notices_retreat';
import * as migration_20261128_150000_notices_4_9_december from './20261128_150000_notices_4_9_december';
import * as migration_20261205_090000_notices_update_5_december from './20261205_090000_notices_update_5_december';
import * as migration_20261205_120000_contact_and_retreat_line from './20261205_120000_contact_and_retreat_line';
import * as migration_20261210_083127_payfast_donations from './20261210_083127_payfast_donations';
import * as migration_20261210_085551_payfast_golive from './20261210_085551_payfast_golive';
import * as migration_20261210_120000_liturgical_year_category from './20261210_120000_liturgical_year_category';
import * as migration_20261210_120100_charnock_posts_10_december from './20261210_120100_charnock_posts_10_december';
import * as migration_20261210_220500_remove_charnock_material from './20261210_220500_remove_charnock_material';
import * as migration_20261220_100000_notices_16_30_december from './20261220_100000_notices_16_30_december';
import * as migration_20261220_140000_mass_times_v3 from './20261220_140000_mass_times_v3';
import * as migration_20261220_160000_home_mass_schedule_christmas_week from './20261220_160000_home_mass_schedule_christmas_week';
import * as migration_20261231_100000_saint_andrew_society from './20261231_100000_saint_andrew_society';
import * as migration_20261231_100100_saint_andrew_society_content from './20261231_100100_saint_andrew_society_content';
import * as migration_20261231_100200_saint_andrew_society_whatsapp from './20261231_100200_saint_andrew_society_whatsapp';
import * as migration_20261231_100300_saint_andrew_society_golive from './20261231_100300_saint_andrew_society_golive';
import * as migration_20261231_100400_saint_andrew_society_wording from './20261231_100400_saint_andrew_society_wording';

export const migrations = [
  {
    up: migration_20261023_160055_initial.up,
    down: migration_20261023_160055_initial.down,
    name: '20261023_160055_initial',
  },
  {
    up: migration_20261023_164011_blob_storage_fields.up,
    down: migration_20261023_164011_blob_storage_fields.down,
    name: '20261023_164011_blob_storage_fields',
  },
  {
    up: migration_20261023_180406_feasts_calendar.up,
    down: migration_20261023_180406_feasts_calendar.down,
    name: '20261023_180406_feasts_calendar',
  },
  {
    up: migration_20261023_182725_homilies_and_auto_updates.up,
    down: migration_20261023_182725_homilies_and_auto_updates.down,
    name: '20261023_182725_homilies_and_auto_updates',
  },
  {
    up: migration_20261024_221910_spam_protection.up,
    down: migration_20261024_221910_spam_protection.down,
    name: '20261024_221910_spam_protection',
  },
  {
    up: migration_20261025_190000_christ_the_king_procession.up,
    down: migration_20261025_190000_christ_the_king_procession.down,
    name: '20261025_190000_christ_the_king_procession',
  },
  {
    up: migration_20261025_210000_christ_the_king_photos.up,
    down: migration_20261025_210000_christ_the_king_photos.down,
    name: '20261025_210000_christ_the_king_photos',
  },
  {
    up: migration_20261104_084815_notice_until.up,
    down: migration_20261104_084815_notice_until.down,
    name: '20261104_084815_notice_until',
  },
  {
    up: migration_20261104_090000_november_notices_all_saints.up,
    down: migration_20261104_090000_november_notices_all_saints.down,
    name: '20261104_090000_november_notices_all_saints',
  },
  {
    up: migration_20261105_191143_announcement_banner.up,
    down: migration_20261105_191143_announcement_banner.down,
    name: '20261105_191143_announcement_banner',
  },
  {
    up: migration_20261105_192000_christmas_market_banner.up,
    down: migration_20261105_192000_christmas_market_banner.down,
    name: '20261105_192000_christmas_market_banner',
  },
  {
    up: migration_20261105_193000_notices_6_16_november.up,
    down: migration_20261105_193000_notices_6_16_november.down,
    name: '20261105_193000_notices_6_16_november',
  },
  {
    up: migration_20261105_200000_christmas_market_copy.up,
    down: migration_20261105_200000_christmas_market_copy.down,
    name: '20261105_200000_christmas_market_copy',
  },
  {
    up: migration_20261105_210000_parish_fete_photo.up,
    down: migration_20261105_210000_parish_fete_photo.down,
    name: '20261105_210000_parish_fete_photo',
  },
  {
    up: migration_20261106_080935_phone_default.up,
    down: migration_20261106_080935_phone_default.down,
    name: '20261106_080935_phone_default',
  },
  {
    up: migration_20261113_090000_notices_13_23_november.up,
    down: migration_20261113_090000_notices_13_23_november.down,
    name: '20261113_090000_notices_13_23_november',
  },
  {
    up: migration_20261119_090000_notices_retreat.up,
    down: migration_20261119_090000_notices_retreat.down,
    name: '20261119_090000_notices_retreat',
  },
  {
    up: migration_20261128_150000_notices_4_9_december.up,
    down: migration_20261128_150000_notices_4_9_december.down,
    name: '20261128_150000_notices_4_9_december',
  },
  {
    up: migration_20261205_090000_notices_update_5_december.up,
    down: migration_20261205_090000_notices_update_5_december.down,
    name: '20261205_090000_notices_update_5_december',
  },
  {
    up: migration_20261205_120000_contact_and_retreat_line.up,
    down: migration_20261205_120000_contact_and_retreat_line.down,
    name: '20261205_120000_contact_and_retreat_line',
  },
  {
    up: migration_20261210_083127_payfast_donations.up,
    down: migration_20261210_083127_payfast_donations.down,
    name: '20261210_083127_payfast_donations',
  },
  {
    up: migration_20261210_085551_payfast_golive.up,
    down: migration_20261210_085551_payfast_golive.down,
    name: '20261210_085551_payfast_golive',
  },
  {
    up: migration_20261210_120000_liturgical_year_category.up,
    down: migration_20261210_120000_liturgical_year_category.down,
    name: '20261210_120000_liturgical_year_category',
  },
  {
    up: migration_20261210_120100_charnock_posts_10_december.up,
    down: migration_20261210_120100_charnock_posts_10_december.down,
    name: '20261210_120100_charnock_posts_10_december',
  },
  {
    up: migration_20261210_220500_remove_charnock_material.up,
    down: migration_20261210_220500_remove_charnock_material.down,
    name: '20261210_220500_remove_charnock_material',
  },
  {
    up: migration_20261220_100000_notices_16_30_december.up,
    down: migration_20261220_100000_notices_16_30_december.down,
    name: '20261220_100000_notices_16_30_december',
  },
  {
    up: migration_20261220_140000_mass_times_v3.up,
    down: migration_20261220_140000_mass_times_v3.down,
    name: '20261220_140000_mass_times_v3',
  },
  {
    up: migration_20261220_160000_home_mass_schedule_christmas_week.up,
    down: migration_20261220_160000_home_mass_schedule_christmas_week.down,
    name: '20261220_160000_home_mass_schedule_christmas_week',
  },
  {
    up: migration_20261231_100000_saint_andrew_society.up,
    down: migration_20261231_100000_saint_andrew_society.down,
    name: '20261231_100000_saint_andrew_society',
  },
  {
    up: migration_20261231_100100_saint_andrew_society_content.up,
    down: migration_20261231_100100_saint_andrew_society_content.down,
    name: '20261231_100100_saint_andrew_society_content',
  },
  {
    up: migration_20261231_100200_saint_andrew_society_whatsapp.up,
    down: migration_20261231_100200_saint_andrew_society_whatsapp.down,
    name: '20261231_100200_saint_andrew_society_whatsapp',
  },
  {
    up: migration_20261231_100300_saint_andrew_society_golive.up,
    down: migration_20261231_100300_saint_andrew_society_golive.down,
    name: '20261231_100300_saint_andrew_society_golive',
  },
  {
    up: migration_20261231_100400_saint_andrew_society_wording.up,
    down: migration_20261231_100400_saint_andrew_society_wording.down,
    name: '20261231_100400_saint_andrew_society_wording',
  },
];
