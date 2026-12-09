import automatedSystemStructure from "./automated-system-structure";
import memoryElectrical from "./memory-electrical";
import memoryElectronic from "./memory-electronic";
import rsLatch from "./rs-latch";
import synchronousFlipflops from "./synchronous-flipflops";
import ne555 from "./ne555";
import ne555Clock from "./ne555-clock";
import logicGateClock from "./logic-gate-clock";
import registersD from "./registers-d";
import register74198 from "./register-74198";
import asyncCounterJk from "./async-counter-jk";
import counter7490 from "./counter-7490";
import timerRc from "./timer-rc";
import timerCounters from "./timer-counters";
import timerNe555 from "./timer-ne555";
import grafcetBasics from "./grafcet-basics";
import grafcetSingleSequence from "./grafcet-single-sequence";
import grafcetAlternative from "./grafcet-alternative";
import grafcetSimultaneous from "./grafcet-simultaneous";
import pointOfView from "./point-of-view";
import gemmaStructure from "./gemma-structure";
import gemmaModes from "./gemma-modes";
import gemmaApplication from "./gemma-application";
import taskGrafcets from "./task-grafcets";
import hierarchicalGrafcets from "./hierarchical-grafcets";
import electricSequencerSingle from "./electric-sequencer-single";
import electricSequencerChoice from "./electric-sequencer-choice";
import wiredGrafcet from "./wired-grafcet";
import pneumaticSequencerSingle from "./pneumatic-sequencer-single";
import pneumaticSequencerChoice from "./pneumatic-sequencer-choice";
import plcLadder from "./plc-ladder";
import plcSingleSequence from "./plc-single-sequence";
import plcFunctionBlocks from "./plc-function-blocks";
import plcSimultaneous from "./plc-simultaneous";
import picArchitecture from "./pic-architecture";
import picMemory from "./pic-memory";
import picRegisters from "./pic-registers";
import picAssembly from "./pic-assembly";
import picInitDelay from "./pic-init-delay";
import picLampButton from "./pic-lamp-button";
import transformerPrinciple from "./transformer-principle";
import transformerTests from "./transformer-tests";
import transformerEfficiency from "./transformer-efficiency";
import thyristor from "./thyristor";
import controlledRectifiers from "./controlled-rectifiers";
import rectifiedValues from "./rectified-values";
import threePhaseProduction from "./three-phase-production";
import fresnel from "./fresnel";
import starCoupling from "./star-coupling";
import deltaCoupling from "./delta-coupling";
import threePhasePower from "./three-phase-power";
import twoWattmeter from "./two-wattmeter";
import rotatingField from "./rotating-field";
import asyncMotorPrinciple from "./async-motor-principle";
import slipPower from "./slip-power";
import torqueEfficiency from "./torque-efficiency";
import motorSupplyLine from "./motor-supply-line";
import directStart from "./direct-start";
import starDeltaStart from "./star-delta-start";
import stepperTypes from "./stepper-types";
import stepperPermanentMagnet from "./stepper-permanent-magnet";
import stepperShiftRegister from "./stepper-shift-register";
import stepperSaa1027 from "./stepper-saa1027";
import stepperReluctance from "./stepper-reluctance";
import powerAmplificationPrinciple from "./power-amplification-principle";
import classB from "./class-b";
import mosfet from "./mosfet";
import darlington from "./darlington";
import triac from "./triac";
import acquisitionChain from "./acquisition-chain";
import proximitySensors from "./proximity-sensors";
import dac0800 from "./dac0800";
import dacOpamp from "./dac-opamp";
import adc0804 from "./adc0804";
import adcApplication from "./adc-application";

// ملفات محتوى الدروس، حسب slug الدرس في المنهج. لإضافة درس: ملف جديد هنا بالصيغة نفسها،
// ثم سطر في هذا الجدول. اختبار src/lib/lessons/lessons.test.ts يتحقق من كل ملف.
export const LESSON_SOURCES: Record<string, string> = {
  "automated-system-structure": automatedSystemStructure,
  "memory-electrical": memoryElectrical,
  "memory-electronic": memoryElectronic,
  "rs-latch": rsLatch,
  "synchronous-flipflops": synchronousFlipflops,
  ne555: ne555,
  "ne555-clock": ne555Clock,
  "logic-gate-clock": logicGateClock,
  "registers-d": registersD,
  "register-74198": register74198,
  "async-counter-jk": asyncCounterJk,
  "counter-7490": counter7490,
  "timer-rc": timerRc,
  "timer-counters": timerCounters,
  "timer-ne555": timerNe555,
  "grafcet-basics": grafcetBasics,
  "grafcet-single-sequence": grafcetSingleSequence,
  "grafcet-alternative": grafcetAlternative,
  "grafcet-simultaneous": grafcetSimultaneous,
  "point-of-view": pointOfView,
  "gemma-structure": gemmaStructure,
  "gemma-modes": gemmaModes,
  "gemma-application": gemmaApplication,
  "task-grafcets": taskGrafcets,
  "hierarchical-grafcets": hierarchicalGrafcets,
  "electric-sequencer-single": electricSequencerSingle,
  "electric-sequencer-choice": electricSequencerChoice,
  "wired-grafcet": wiredGrafcet,
  "pneumatic-sequencer-single": pneumaticSequencerSingle,
  "pneumatic-sequencer-choice": pneumaticSequencerChoice,
  "plc-ladder": plcLadder,
  "plc-single-sequence": plcSingleSequence,
  "plc-function-blocks": plcFunctionBlocks,
  "plc-simultaneous": plcSimultaneous,
  "pic-architecture": picArchitecture,
  "pic-memory": picMemory,
  "pic-registers": picRegisters,
  "pic-assembly": picAssembly,
  "pic-init-delay": picInitDelay,
  "pic-lamp-button": picLampButton,
  "transformer-principle": transformerPrinciple,
  "transformer-tests": transformerTests,
  "transformer-efficiency": transformerEfficiency,
  "thyristor": thyristor,
  "controlled-rectifiers": controlledRectifiers,
  "rectified-values": rectifiedValues,
  "three-phase-production": threePhaseProduction,
  "fresnel": fresnel,
  "star-coupling": starCoupling,
  "delta-coupling": deltaCoupling,
  "three-phase-power": threePhasePower,
  "two-wattmeter": twoWattmeter,
  "rotating-field": rotatingField,
  "async-motor-principle": asyncMotorPrinciple,
  "slip-power": slipPower,
  "torque-efficiency": torqueEfficiency,
  "motor-supply-line": motorSupplyLine,
  "direct-start": directStart,
  "star-delta-start": starDeltaStart,
  "stepper-types": stepperTypes,
  "stepper-permanent-magnet": stepperPermanentMagnet,
  "stepper-shift-register": stepperShiftRegister,
  "stepper-saa1027": stepperSaa1027,
  "stepper-reluctance": stepperReluctance,
  "power-amplification-principle": powerAmplificationPrinciple,
  "class-b": classB,
  mosfet: mosfet,
  darlington: darlington,
  triac: triac,
  "acquisition-chain": acquisitionChain,
  "proximity-sensors": proximitySensors,
  dac0800: dac0800,
  "dac-opamp": dacOpamp,
  adc0804: adc0804,
  "adc-application": adcApplication,
};
