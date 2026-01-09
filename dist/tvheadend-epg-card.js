class TvheadendEpgCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    this._hass = null;
    this._epg = [];
    this._entryId = null;
    this._loading = false;
    this._error = null;
  }

  setConfig(config) {
    this.config = config || {};
  }

  set hass(hass) {
    this._hass = hass;

    // Entry ID felderítése csak egyszer
    if (!this._entryId && hass) {
      this._resolveEntryId();
    }

    this._render();
  }

  connectedCallback() {
    // ha már megvan az entry_id → frissítünk
    if (this._entryId) {
      this._fetchEpg();
    }
  }

  /* -----------------------------
   * ENTRY_ID FELDERÍTÉS
   * ----------------------------- */
  async _resolveEntryId() {
    try {
      const entries = await this._hass.connection.sendMessagePromise({
        type: "config_entries/get",
        domain: "tvheadend_epg",
      });

      if (!entries || !entries.length) {
        this._error = "TVHeadend EPG integráció nem található";
        this._render();
        return;
      }

      // Jelenleg: első entry használata
      this._entryId = entries[0].entry_id;

      // Entry megvan → EPG lekérés
      await this._fetchEpg();
    } catch (err) {
      console.error("Entry ID felderítési hiba:", err);
      this._error = "Nem sikerült az integráció azonosítása";
      this._render();
    }
  }

  /* -----------------------------
   * EPG LEKÉRÉS (WebSocket)
   * ----------------------------- */
  async _fetchEpg() {
    if (!this._hass || !this._entryId) return;

    this._loading = true;
    this._error = null;
    this._render();

    try {
      const result = await this._hass.connection.sendMessagePromise({
        type: "tvheadend_epg/fetch",
        entry_id: this._entryId,
      });

      this._epg = Array.isArray(result.epg) ? result.epg : [];
    } catch (err) {
      console.error("EPG fetch hiba:", err);
      this._error = "EPG adatok nem érhetők el";
    } finally {
      this._loading = false;
      this._render();
    }
  }

  /* -----------------------------
   * RENDER
   * ----------------------------- */
  _render() {
    if (!this.shadowRoot) return;

    const style = `
      <style>
        ha-card {
          padding: 16px;
        }
        .header {
          font-size: 18px;
          font-weight: 600;
          margin-bottom: 12px;
        }
        .loading {
          opacity: 0.7;
        }
        .error {
          color: var(--error-color);
        }
        .program {
          padding: 8px 0;
          border-bottom: 1px solid var(--divider-color);
        }
        .title {
          font-weight: 500;
        }
        .time {
          font-size: 12px;
          opacity: 0.7;
        }
      </style>
    `;

    let content = "";

    if (this._loading) {
      content = `<div class="loading">EPG frissítése…</div>`;
    } else if (this._error) {
      content = `<div class="error">${this._error}</div>`;
    } else if (!this._epg.length) {
      content = `<div>Nincs EPG adat</div>`;
    } else {
      content = this._epg
        .map(
          (p) => `
          <div class="program">
            <div class="title">${p.title || "Névtelen műsor"}</div>
            <div class="time">
              ${this._fmt(p.start)} – ${this._fmt(p.end)}
            </div>
          </div>
        `
        )
        .join("");
    }

    this.shadowRoot.innerHTML = `
      ${style}
      <ha-card>
        <div class="header">TVHeadend EPG</div>
        ${content}
      </ha-card>
    `;
  }

  _fmt(ts) {
    if (!ts) return "";
    const d = new Date(ts * 1000);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  getCardSize() {
    return Math.max(3, this._epg.length);
  }
}

customElements.define("tvheadend-epg-card", TvheadendEpgCard);
