(() => {
    "use strict";

    const root = document.querySelector(".profile-orbs");
    if (!root) return;

    const config = {
        proximity: 224,
        emergence: 176,
        reach: 108,
        maxExtension: 54,
        armLengthScale: 0.5,
        github: { stiffness: 220, damping: 22, period: 3.6, phase: 0.4, wiggle: 2.1 },
        linkedin: { stiffness: 170, damping: 24, period: 4.6, phase: 1.8, wiggle: 1.2 }
    };
    const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
    const smooth = (outer, inner, distance) => {
        const t = clamp((outer - distance) / (outer - inner));
        return t * t * (3 - 2 * t);
    };

    class SpringValue {
        constructor(value = 0) {
            this.reset(value);
        }

        reset(value) {
            this.value = value;
            this.velocity = 0;
        }

        update(target, dt, { stiffness, damping }) {
            const acceleration = stiffness * (target - this.value) - damping * this.velocity;
            this.velocity += acceleration * dt;
            this.value += this.velocity * dt;
            return this.value;
        }
    }

    function svgElement(parent, tag, attributes) {
        const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
        for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
        parent.append(element);
        return element;
    }

    class ProceduralArm {
        constructor(layer, side) {
            this.side = side;
            this.extension = new SpringValue();
            this.wristX = new SpringValue();
            this.wristY = new SpringValue();
            this.rotation = new SpringValue();
            this.curl = new SpringValue();
            this.group = svgElement(layer, "g", { visibility: "hidden" });
            this.strokes = [
                ["outline", 13], ["color", 10], ["shine", 2.3]
            ].map(([color, width]) => svgElement(this.group, "path", {
                class: "profile-orbs__arm-" + color, fill: "none",
                "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round"
            }));
            const glove = svgElement(this.group, "g", {});
            this.glove = glove;
            this.palm = svgElement(glove, "path", {
                fill: "#fff", stroke: "#101a2b", "stroke-width": 1.6, "stroke-linejoin": "round"
            });
            svgElement(glove, "path", {
                d: "M2 3Q9 9 17 5Q15 11 8 10L3 7Z", fill: "#becbe1"
            });
            svgElement(glove, "path", {
                d: "M-2-5Q0 1-1 6L3 7Q5 1 3-6Z",
                fill: "#e1eaf6", stroke: "#101a2b", "stroke-width": 1.4
            });
            svgElement(glove, "path", {
                d: "M6-2q3-3 7-2M8 2l4-1", fill: "none",
                stroke: "#8799b4", "stroke-width": 0.85, "stroke-linecap": "round"
            });
        }

        update(orb, aim, emerge, close, dt) {
            const { radius, centerX, centerY, angle, scaleX, scaleY, settings } = orb;
            const side = this.side;
            // Rotate and scale the local shoulder in the same order as the CSS body.
            const localX = side * radius * 0.96 * scaleX;
            const localY = radius * 0.24 * scaleY;
            const shoulderX = centerX + localX * Math.cos(angle) - localY * Math.sin(angle);
            const shoulderY = centerY + localX * Math.sin(angle) + localY * Math.cos(angle);

            const extension = clamp(this.extension.update(emerge, dt, settings));
            const curl = clamp(this.curl.update(close, dt, settings));
            const spread = 16 + 8 * (1 - close);
            let targetX = shoulderX;
            let targetY = shoulderY;
            if (aim) {
                // Keep each palm on its own side even when the pointer crosses the center.
                const offsetX = side * spread * (1 - 0.34 * Math.abs(aim.unitX));
                const offsetY = -side * aim.unitX * spread * 0.88;
                const dx = aim.x + offsetX - shoulderX;
                const dy = Math.min(aim.y + offsetY, radius * 2 + 15) - shoulderY;
                const distance = Math.hypot(dx, dy);
                const reach = config.armLengthScale * Math.min(1, config.maxExtension / Math.max(distance, 1));
                targetX += dx * reach;
                targetY += dy * reach;
            }

            // The wrist springs keep their momentum as the extension spring retracts.
            const wristX = this.wristX.update(targetX - shoulderX, dt, settings) * extension;
            const wristY = this.wristY.update(targetY - shoulderY, dt, settings) * extension;
            const endX = shoulderX + wristX;
            const endY = shoulderY + wristY;
            const distance = Math.hypot(wristX, wristY);
            const desired = Math.atan2(wristY, wristX);
            const delta = desired - this.rotation.value;
            const nearest = this.rotation.value + Math.atan2(Math.sin(delta), Math.cos(delta));
            const rotation = this.rotation.update(distance > 2 ? nearest : this.rotation.value, dt, settings);
            this.pose = { extension, curl, shoulderX, shoulderY, endX, endY, wristX, wristY, distance, rotation };
        }

        render() {
            const { extension, curl, shoulderX, shoulderY, endX, endY, wristX, wristY, distance, rotation } = this.pose;
            if (extension < 0.025 || distance < 1.5) {
                this.group.setAttribute("visibility", "hidden");
                return;
            }
            this.group.setAttribute("visibility", "visible");
            this.group.setAttribute("opacity", smooth(0.025, 0.33, extension));

            // Leave the shoulder outward, then curve through an elbow offset from the wrist chord.
            const bend = Math.min(13 * config.armLengthScale, distance * 0.45);
            const controlX = shoulderX + this.side * Math.min(23 * config.armLengthScale, distance * 0.65);
            const controlY = shoulderY + bend;
            const wristControlX = endX - wristX * 0.29 + this.side * bend * 0.72;
            const wristControlY = endY - wristY * 0.29 + bend * 0.65;
            const path = `M${shoulderX},${shoulderY} C${controlX},${controlY} ${wristControlX},${wristControlY} ${endX},${endY}`;
            for (const stroke of this.strokes) stroke.setAttribute("d", path);
            this.strokes[2].setAttribute("transform", "translate(0 -2)");

            const size = 0.4 + extension * 0.62;
            this.glove.setAttribute("transform",
                `translate(${endX} ${endY}) rotate(${rotation * 180 / Math.PI}) scale(${size} ${-this.side * size})`);
            const tips = 4 * curl;
            this.palm.setAttribute("d",
                `M1-5C4-6 3-11 7-13Q11-14 11-10L10-7
                Q${13 - curl}-8 ${16 - tips}-11Q${20 - tips}-13 ${21 - tips}-9Q${21 - tips}-7 16-4
                Q${22 - tips}-8 ${24 - tips}-6Q${27 - tips}-3 17 0
                Q${24 - tips}-1 ${25 - tips} 2Q${26 - tips} 5 17 5
                Q${22 - tips} 7 ${20 - tips} 10Q${17 - tips} 13 8 10Q2 9 1 4Z`);
        }

        reset() {
            for (const spring of [this.extension, this.wristX, this.wristY, this.rotation, this.curl]) spring.reset(0);
            this.group.setAttribute("visibility", "hidden");
        }
    }

    class ProfileOrb {
        constructor(link) {
            this.stage = link.querySelector(".profile-orbs__stage");
            this.layer = link.querySelector(".profile-orbs__arms");
            this.body = link.querySelector(".profile-orbs__body");
            this.shadow = link.querySelector(".profile-orbs__shadow");
            this.settings = config[link.dataset.orb];
            this.arms = [-1, 1].map(side => new ProceduralArm(this.layer, side));
            this.x = new SpringValue();
            this.y = new SpringValue();
            this.tilt = new SpringValue();
            this.squeeze = new SpringValue();
            this.excitement = new SpringValue();
            this.releaseAt = 0;
            link.addEventListener("pointerdown", event => {
                if (event.isPrimary && event.button === 0 && running) {
                    this.releaseAt = performance.now() + 115;
                    this.squeeze.velocity -= 1.8;
                }
            });
        }

        measure(pointer) {
            this.radius = this.stage.clientWidth / 2;
            const matrix = pointer && this.layer.getScreenCTM();
            this.pointer = matrix ? new DOMPoint(pointer.x, pointer.y).matrixTransform(matrix.inverse()) : null;
        }

        update(time, elapsed, dt) {
            const { radius, settings, pointer } = this;
            const dx = pointer ? pointer.x - radius : 0;
            const dy = pointer ? pointer.y - radius : 0;
            const distance = pointer ? Math.hypot(dx, dy) : Infinity;
            const unitX = dx / Math.max(distance, 1);
            const unitY = dy / Math.max(distance, 1);
            const near = smooth(config.proximity, 72, distance);
            const close = smooth(config.reach, 28, distance);
            const excitement = clamp(this.excitement.update(near, dt, settings));
            const idle = Math.sin(elapsed * 2 * Math.PI / settings.period + settings.phase);
            const wiggle = Math.sin(elapsed * 21) * close;
            const x = this.x.update(unitX * excitement * 10, dt, settings);
            const y = this.y.update(unitY * excitement * 8, dt, settings) + idle * (4 + 2 * excitement);
            const tilt = this.tilt.update(unitX * near * 7 + idle * 0.8 + wiggle * settings.wiggle, dt, settings);
            const scale = this.squeeze.update(time < this.releaseAt ? 0.91 : 1 + wiggle * 0.025, dt, settings);

            this.centerX = radius + x;
            this.centerY = radius + y;
            this.angle = tilt * Math.PI / 180;
            this.scaleY = scale;
            this.scaleX = 1 + (1 - scale) * 0.66;
            this.frame = { x, y, tilt, excitement, idle, close };

            const aim = pointer && { x: pointer.x, y: pointer.y, unitX };
            this.arms.forEach((arm, index) => {
                const emerge = smooth(config.emergence - index * 8, config.reach, distance);
                arm.update(this, aim, emerge, close, dt);
            });
        }

        render() {
            const { x, y, tilt, excitement, idle, close } = this.frame;
            this.body.style.transform = `translate(${x}px, ${y}px) rotate(${tilt}deg) scale(${this.scaleX}, ${this.scaleY})`;
            this.body.style.setProperty("--orb-glow", clamp(excitement * 0.8 + close * 0.2));
            this.shadow.style.transform = `translateX(${x * 0.45}px) scale(${1 + idle * 0.12})`;
            this.shadow.style.opacity = 0.8 + idle * 0.18;
            for (const arm of this.arms) arm.render();
        }

        reset() {
            for (const spring of [this.x, this.y, this.tilt, this.excitement]) spring.reset(0);
            this.squeeze.reset(1);
            this.releaseAt = 0;
            this.body.removeAttribute("style");
            this.shadow.removeAttribute("style");
            for (const arm of this.arms) arm.reset();
        }
    }

    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
    const orbs = Array.from(root.querySelectorAll("[data-orb]"), link => new ProfileOrb(link));
    let pointer = null;
    let visible = false;
    let running = false;
    let frame;
    let previous;
    let elapsed = 0;

    function tick(time) {
        const dt = previous === undefined ? 1 / 60 : Math.min((time - previous) / 1000, 0.04);
        previous = time;
        elapsed += dt;
        for (const orb of orbs) orb.measure(pointer);
        for (const orb of orbs) orb.update(time, elapsed, dt);
        for (const orb of orbs) orb.render();
        frame = requestAnimationFrame(tick);
    }

    function syncMotion() {
        const enabled = finePointer.matches && !preference.matches;
        const next = enabled && visible && !document.hidden;
        if (running === next) return;
        running = next;
        if (running) {
            previous = undefined;
            frame = requestAnimationFrame(tick);
        } else {
            cancelAnimationFrame(frame);
            pointer = null;
            for (const orb of orbs) orb.reset();
        }
    }

    window.addEventListener("pointermove", event => {
        if (running && event.pointerType === "mouse") pointer = { x: event.clientX, y: event.clientY };
        else pointer = null;
    }, { passive: true });
    const clearPointer = () => { pointer = null; };
    document.documentElement.addEventListener("pointerleave", clearPointer);
    window.addEventListener("pointercancel", clearPointer);
    window.addEventListener("blur", clearPointer);
    for (const query of [preference, finePointer]) query.addEventListener("change", syncMotion);
    document.addEventListener("visibilitychange", syncMotion);
    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        syncMotion();
    }).observe(root.closest(".arcade-hero"));

    for (const orb of orbs) orb.reset();
    syncMotion();
})();
