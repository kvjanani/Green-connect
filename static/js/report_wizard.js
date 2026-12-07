/* Multi-step Report Submission Wizard (Details -> Evidence -> Location -> AI Review) */
(function () {
  const form = document.getElementById("reportWizardForm");
  if (!form) return;

  let currentStep = 1;
  const totalSteps = 4;
  let selectedFiles = [];
  let pickerMap = null;
  let pickerMarker = null;

  const steps = document.querySelectorAll(".wizard-step");
  const stepPills = document.querySelectorAll(".gc-step-pill");
  const prevBtn = document.getElementById("wizardPrevBtn");
  const nextBtn = document.getElementById("wizardNextBtn");
  const submitBtn = document.getElementById("wizardSubmitBtn");
  const fileInput = document.getElementById("evidenceImagesInput");
  const dropzone = document.getElementById("imageDropzone");
  const previewContainer = document.getElementById("imagePreviewGrid");
  const uploadProgressWrap = document.getElementById("uploadProgressWrap");
  const uploadProgressBar = document.getElementById("uploadProgressBar");

  const latInput = document.getElementById("id_latitude");
  const lngInput = document.getElementById("id_longitude");
  const addrInput = document.getElementById("id_address");
  const locateBtn = document.getElementById("detectLocationBtn");
  const runAiBtn = document.getElementById("runAiAnalysisBtn");
  const aiPayloadField = document.getElementById("aiPayloadJsonInput");

  function syncFileInput() {
    if (!fileInput || typeof DataTransfer === "undefined") return;
    const dt = new DataTransfer();
    selectedFiles.forEach((f) => dt.items.add(f));
    fileInput.files = dt.files;
  }

  function renderPreviews() {
    if (!previewContainer) return;
    previewContainer.innerHTML = "";
    selectedFiles.forEach((file, idx) => {
      const col = document.createElement("div");
      col.className = "col-6 col-md-4";
      const url = URL.createObjectURL(file);
      col.innerHTML = `
        <div class="card h-100 p-2 position-relative">
          <img src="${url}" class="gc-preview-thumb" alt="Uploaded evidence preview ${idx + 1}">
          <div class="small text-truncate mt-1">${file.name}</div>
          <button type="button" class="btn btn-sm btn-danger position-absolute top-0 end-0 m-2" data-remove-idx="${idx}" aria-label="Remove image ${idx + 1}">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>
      `;
      previewContainer.appendChild(col);
    });

    previewContainer.querySelectorAll("[data-remove-idx]").forEach((btn) => {
      btn.addEventListener("click", function () {
        const idx = parseInt(this.getAttribute("data-remove-idx"), 10);
        selectedFiles.splice(idx, 1);
        syncFileInput();
        renderPreviews();
      });
    });
  }

  function addFiles(fileList) {
    const maxFiles = parseInt(form.getAttribute("data-max-images") || "5", 10);
    const maxBytes = parseInt(form.getAttribute("data-max-size-mb") || "5", 10) * 1024 * 1024;
    const allowed = ["image/jpeg", "image/png", "image/webp"];

    if (uploadProgressWrap && uploadProgressBar) {
      uploadProgressWrap.classList.remove("d-none");
      uploadProgressBar.style.width = "35%";
    }

    Array.from(fileList).forEach((file) => {
      if (selectedFiles.length >= maxFiles) return;
      if (!allowed.includes(file.type)) {
        alert(`Unsupported file type: ${file.name}. Use JPG, PNG, or WEBP.`);
        return;
      }
      if (file.size > maxBytes) {
        alert(`${file.name} exceeds the maximum size limit.`);
        return;
      }
      selectedFiles.push(file);
    });

    syncFileInput();
    renderPreviews();

    if (uploadProgressWrap && uploadProgressBar) {
      uploadProgressBar.style.width = "100%";
      setTimeout(() => {
        uploadProgressWrap.classList.add("d-none");
        uploadProgressBar.style.width = "0%";
      }, 600);
    }
  }

  if (dropzone && fileInput) {
    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fileInput.click();
      }
    });
    dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropzone.classList.add("dragover");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
      if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
    });
    fileInput.addEventListener("change", (e) => {
      if (e.target.files) addFiles(e.target.files);
    });
  }

  function initPickerMap() {
    const mapEl = document.getElementById("locationPickerMap");
    if (!mapEl || typeof L === "undefined") return;
    if (pickerMap) {
      setTimeout(() => pickerMap.invalidateSize(), 150);
      return;
    }

    const startLat = parseFloat(latInput.value) || 37.7749;
    const startLng = parseFloat(lngInput.value) || -122.4194;
    pickerMap = L.map("locationPickerMap").setView([startLat, startLng], 14);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(pickerMap);

    pickerMarker = L.marker([startLat, startLng], { draggable: true }).addTo(pickerMap);

    function updateCoords(lat, lng) {
      latInput.value = lat.toFixed(6);
      lngInput.value = lng.toFixed(6);
    }

    pickerMarker.on("dragend", function (e) {
      const pos = e.target.getLatLng();
      updateCoords(pos.lat, pos.lng);
    });

    pickerMap.on("click", function (e) {
      pickerMarker.setLatLng(e.latlng);
      updateCoords(e.latlng.lat, e.latlng.lng);
    });

    if (locateBtn) {
      locateBtn.addEventListener("click", function () {
        if (!navigator.geolocation) {
          alert("Browser geolocation is not available.");
          return;
        }
        locateBtn.disabled = true;
        navigator.geolocation.getCurrentPosition(
          function (pos) {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            pickerMarker.setLatLng([lat, lng]);
            pickerMap.setView([lat, lng], 16);
            updateCoords(lat, lng);
            locateBtn.disabled = false;
          },
          function () {
            alert("Location permission denied or unavailable. Please click the map manually.");
            locateBtn.disabled = false;
          }
        );
      });
    }
  }

  function runAiReview() {
    const aiLoading = document.getElementById("aiLoadingState");
    const aiCard = document.getElementById("aiResultCard");
    const aiError = document.getElementById("aiErrorBanner");

    const title = (document.getElementById("id_title").value || "").trim();
    const description = (document.getElementById("id_description").value || "").trim();
    const categoryId = document.getElementById("id_category").value;

    if (aiLoading) aiLoading.classList.remove("d-none");
    if (aiCard) aiCard.classList.add("d-none");
    if (aiError) aiError.classList.add("d-none");

    const fd = new FormData();
    fd.append("title", title);
    fd.append("description", description);
    if (categoryId) fd.append("category", categoryId);
    selectedFiles.slice(0, 3).forEach((f) => fd.append("evidence_images", f));

    const csrfToken = form.querySelector('input[name="csrfmiddlewaretoken"]').value;

    fetch("/api/v1/ai/analyze/", {
      method: "POST",
      headers: { "X-CSRFToken": csrfToken },
      body: fd,
    })
      .then((res) => {
        if (!res.ok) throw new Error("AI request failed");
        return res.json();
      })
      .then((data) => {
        if (aiLoading) aiLoading.classList.add("d-none");
        if (aiCard) aiCard.classList.remove("d-none");

        const analysis = data.analysis || {};
        document.getElementById("aiModeBadge").textContent = data.is_demo_mode
          ? "Demo AI Mode (Simulated)"
          : "Gemini AI Analysis";
        document.getElementById("aiCategoryVal").textContent =
          data.suggested_category_name || analysis.category || "Other";
        document.getElementById("aiConfidenceVal").textContent = `${analysis.confidence || 0}%`;
        document.getElementById("aiSeverityVal").textContent = (analysis.severity || "medium").toUpperCase();
        document.getElementById("aiPriorityVal").textContent = (analysis.priority || "medium").toUpperCase();
        document.getElementById("aiDepartmentVal").textContent = analysis.suggested_department || "-";
        document.getElementById("aiSummaryVal").textContent = analysis.summary || "";
        document.getElementById("aiActionVal").textContent = analysis.recommended_action || "";

        if (aiPayloadField) {
          aiPayloadField.value = JSON.stringify({
            ...analysis,
            is_demo_mode: data.is_demo_mode,
            model_name: data.model_name,
          });
        }
      })
      .catch(() => {
        if (aiLoading) aiLoading.classList.add("d-none");
        if (aiError) aiError.classList.remove("d-none");
      });
  }

  function validateStep(step) {
    if (step === 1) {
      const title = (document.getElementById("id_title").value || "").trim();
      const desc = (document.getElementById("id_description").value || "").trim();
      const cat = document.getElementById("id_category").value;
      const confirmed = document.getElementById("id_confirmed_accurate").checked;
      if (title.length < 5) {
        alert("Please enter an issue title of at least 5 characters.");
        return false;
      }
      if (desc.length < 15) {
        alert("Please enter a detailed description (at least 15 characters).");
        return false;
      }
      if (!cat) {
        alert("Please select an environmental category.");
        return false;
      }
      if (!confirmed) {
        alert("Please confirm that the information provided is accurate.");
        return false;
      }
    }
    if (step === 3) {
      if (!addrInput.value.trim()) {
        alert("Please provide a street address or landmark.");
        return false;
      }
    }
    return true;
  }

  function showStep(step) {
    currentStep = step;
    steps.forEach((el) => {
      const s = parseInt(el.getAttribute("data-step"), 10);
      el.classList.toggle("d-none", s !== currentStep);
    });
    stepPills.forEach((pill) => {
      const s = parseInt(pill.getAttribute("data-step-pill"), 10);
      pill.classList.toggle("active", s === currentStep);
      pill.classList.toggle("completed", s < currentStep);
    });

    if (prevBtn) prevBtn.classList.toggle("d-none", currentStep === 1);
    if (nextBtn) nextBtn.classList.toggle("d-none", currentStep === totalSteps);
    if (submitBtn) submitBtn.classList.toggle("d-none", currentStep !== totalSteps);

    if (currentStep === 3) initPickerMap();
    if (currentStep === 4) runAiReview();
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", function () {
      if (!validateStep(currentStep)) return;
      if (currentStep < totalSteps) showStep(currentStep + 1);
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener("click", function () {
      if (currentStep > 1) showStep(currentStep - 1);
    });
  }

  if (runAiBtn) {
    runAiBtn.addEventListener("click", runAiReview);
  }

  showStep(1);
})();
