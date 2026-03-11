# Project Overview

The aim of this project is to create a simulation SDK with Python that allows for power deployment strategy simulation in Formula 1 racing. 

# Foundation

## Circuits
The Formula 1 calendar has multiple eligible circuits at which races are conducted. For simplicity, this project should focus on 10 representative circuits:

* Silverstone
* Suzuka
* Bahrain
* Catalunya
* Spa
* Melbourne
* Abu Dhabi
* Baku
* Mexico City
* China

## Relevant Data Sources
There are a few freely available APIs that serve F1 telemetry data. This project should make use of the one that is easiest to setup, and packages/serves telemetry data in a format that is friendly to the central goal of this project. Use Web Search to identify the most appropriate API to use. 

When pulling historical telemetry data, restrict data used for training, comparisions and basis formation no older than 2022. Older telemetry data will not be sufficiently relevant to modeling how the current PU regulation works. 

## Power Unit Overview

F1 power units in 2026 split power delivery between the ICE (400kW) and the MGU-K (350kW). Historical data from 2022 until the present will represent an older PU formula where electrical deployment was only 120kW, and the ICE provided up to 550kW. The project will have to use historical telemetry data on energy deployment and top speeds to model how the new regulation PU will perform, for the sake of this simulation project. 

# What is the kind of simulation we want to perform?

A maximum of 350kW energy deployment is available to a car over a lap. Once expended, there is a charge factor that limits how quickly a car can recharge, to what extent it can recharge, and a deceleration factor that limits top speed under regeneration and engine braking. Ultimately, the consequence is that how strategically a car deploys available energy determines whether it achieves a lap time faster than a reference laptime. 

The reference lap time will be a laptime that is simulated with a very naive energy deployment strategy: i.e. energy is deployed at some appropriate kW/second or kW/meters such that all available 350kW can be expended. The battery a.k.a. Energy Store is capped at a maximum state-of-charge difference of 4 MJ, and at full 350kW deployment, this equates to roughly 11.4–11.5 seconds of continuous power. 

From the opening race weekend, teams at the Australian GP are estimated to recover only 3–4 MJ of electrical energy per lap. This number will vary for other tracks, but this is a useful starting point. There is a `.jsx` battery sim dashboard for the 2026 regulationsyou can use as a reference and a list of sources available under `./research/`. 

## Methodology

There are a few broad tasks we need to complete for such a simulation study to be possible. 

## Reference PU Energy Deployment Model
Since there is no available telemetry data for new regulations, we must first build an empirical mathematical model for energy deployment of the previous engine regulations where the ICE/ES split was 550/120, using telemetry for the 2022 - 2025 seasons. 

Then, once this model is ready, we can adapt it for the new power split. This would need to account for the change in minimum weight for 2022-2025 cars, their CDA, clipping etc. vs the 2026 PU regulation cars. 

## Assumptions
* The 2022 - 2025 regulations made use of DRS on designated DRS zones for each track. This should be taken into account building the reference model by way of a change in CDA. 
* There are a lot of variables that change between the previous and 2026 regulations:
    - Change in minimum weight
    - Change in aerodynamic philosophy
    - Change in tire compounds

* Taking all of these variables into account catastrophically complicates this simulation exercise. Therefore, it is important to devise some unified heuristic factor that appropriately helps transform car performance between the reference model and the derived model for the 2026 PU. 
* The scope of the simulation study should not be complicated by the following:
    - tire wear
    - fuel load
    - track surface/tarmac composition etc. 

* If there are other factors that threaten to complicate modeling or the scope of the study, the agent should seek clarifying input from it's supervising entity (depending on whether the entity is another agent, or the human user.)

## Simulation Strategy

Each circuit is divided into DRS Zones, and simultaneously three sectors. The DRS zones are typically straights. For the sake of simplicity, the DRS activation zones should be considered equivalent to for the new straight mode, and everywhere else along the circuit, the car should be in corner mode. (The origin of this consideration can be found in `./research/f1_battery_sim.jsx` for more context.)

Once the derived model has been developed, a reference lap time should be simulated for the circuit assuming a naive energy deployment and recharge strategy (i.e. deploy while accelerating on straights or high-speed corners, recharge while downshifting, braking or going through medium and low speed corners.)

Simulate a reference laptime for each circuit in this manner. Then, using appropriate methods (maybe reinforcement learning or any other appropritate estimation technique) create a model that iteratively improves and arrives at the optimum energy deployment and recharging strategy for each circuit. With each iteration of improvement, record the energy deployment stratgy. The forcing function can be whether or not the strategy results in a better lap time than the reference lap time for that track. 

# Step Breakdown

For every step of this project as oulined below, create a directory under `./progress`. At the start of the task, the Supervisor must generate a design document in consultation with the Racing Director for the step, and write it to `./progress/<STEP_NAME>_design_doc.md`. Once a design document is ready, have the human-in-the-loop user review them. If given the green light, proceed with implementation by delegating to the Developer. Answers to the Developer's questions should be developed in partnership with the Racing Director. 

Once the Developer has completed test-driven development for a step, the Supervisor must create a `./progress/<STEP_NAME>_completion_report.md` that documents what was completed, and how. Any assumptions made, sources of ambiguity or heuristics should be called out in the report.

## F1 Telemetry API Selection
First, determine the best F1 telemetry API to use. If utilizing the API requires user intervention (for example setting rate limits, API keys etc.), create a request document under `./requests` that outlines the steps the user needs to take to get you unblocked. Use this strategy for any step that requires user intervention or driving. 

## Telemetry Analysis
Telemetry from the 2022 to 2025 F1 seasons should be downloaded for analysis. Analyze all the available telemetry once it is available, ensure the data is cleaned up and ready for consumption. 

## Reference Model Development
Have the Developer create a reference model. 

## Derived Model Development
Reason about the best way to derive a model for the 2026 PU regulations from the reference model. Unlike the reference model, we do not have historical telemetry data spanning 5 years, so we need to make some educated guesses and heuristics to re-tune the reference model for the new PU regulations. Make sure the project assumptions in this idea document are kept track of. 

Validate the derived model against real world information like projections, estimated lap times on a representative circuit like Bahrain etc. 

## Experimentation

This will be phase-2 of the project. 

