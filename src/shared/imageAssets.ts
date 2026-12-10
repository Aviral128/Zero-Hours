import centralChronosphereChamberImg from '../assets/images/central_chronosphere_chamber_1795605247717.jpg';
import cutsceneCommsArrayImg from '../assets/images/cutscene_comms_array_1795780275901.jpg';
import cutsceneElevatorShaftImg from '../assets/images/cutscene_elevator_shaft_1795780274618.jpg';
import cutsceneResearchArchivesImg from '../assets/images/cutscene_research_archives_1795780278381.jpg';
import drMiraSenPortraitImg from '../assets/images/dr_mira_sen_portrait_1795605246777.jpg';
import echoRealisticPortraitImg from '../assets/images/echo_realistic_portrait_1795832591344.jpg';
import sectorLabEnvironmentImg from '../assets/images/sector_lab_environment_1795774813947.jpg';
import temiRealisticAlertImg from '../assets/images/temi_realistic_alert_1795832589549.jpg';
import temiRealisticCalmImg from '../assets/images/temi_realistic_calm_1795832586930.jpg';
import temiRealisticHappyImg from '../assets/images/temi_realistic_happy_1795832587616.jpg';
import temiRealisticThinkingImg from '../assets/images/temi_realistic_thinking_1795832590990.jpg';
import temporalSectorChamberImg from '../assets/images/temporal_sector_chamber_1795774814711.jpg';
import titleLabBackdropImg from '../assets/images/title_lab_backdrop_1795605244313.jpg';

/**
 * Static ES-imported facility artwork & character portraits.
 * Vite hashes and bundles every image into dist/assets/ during production builds
 * so no raw /src/assets/images/... paths ever 404 in production.
 */
export const IMAGE_ASSETS = {
  centralChronosphereChamber: centralChronosphereChamberImg,
  cutsceneCommsArray: cutsceneCommsArrayImg,
  cutsceneElevatorShaft: cutsceneElevatorShaftImg,
  cutsceneResearchArchives: cutsceneResearchArchivesImg,
  drMiraSenPortrait: drMiraSenPortraitImg,
  echoRealisticPortrait: echoRealisticPortraitImg,
  sectorLabEnvironment: sectorLabEnvironmentImg,
  temiRealisticAlert: temiRealisticAlertImg,
  temiRealisticCalm: temiRealisticCalmImg,
  temiRealisticHappy: temiRealisticHappyImg,
  temiRealisticThinking: temiRealisticThinkingImg,
  temporalSectorChamber: temporalSectorChamberImg,
  titleLabBackdrop: titleLabBackdropImg,
} as const;
