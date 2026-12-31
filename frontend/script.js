var fileInput = document.getElementById("poemFile");
var pick = document.getElementById("pick");
var statusBox = document.getElementById("status");
var goBtn = document.getElementById("go");

function say(text, kind) {
    statusBox.textContent = text;
    statusBox.className = "z" + (kind ? " " + kind : "");
}

// show a preview of the chosen photo
function showPreview(file) {
    if (!file) return;
    var img = document.getElementById("preview");
    if (img.src) URL.revokeObjectURL(img.src);
    img.src = URL.createObjectURL(file);
    document.getElementById("fileName").textContent = file.name;
    pick.classList.add("has");
    say("");
}

fileInput.addEventListener("change", function () { showPreview(fileInput.files[0]); });

["dragenter", "dragover"].forEach(function (n) {
    pick.addEventListener(n, function (e) { e.preventDefault(); pick.classList.add("over"); });
});
["dragleave", "drop"].forEach(function (n) {
    pick.addEventListener(n, function (e) { e.preventDefault(); pick.classList.remove("over"); });
});
pick.addEventListener("drop", function (e) {
    if (e.dataTransfer.files.length) {
        fileInput.files = e.dataTransfer.files;
        showPreview(fileInput.files[0]);
    }
});

async function uploadPoem() {
    var file = fileInput.files[0];

    if (!file) {
        say("Please select a poem image.", "err");
        return;
    }

    var formData = new FormData();
    formData.append("file", file);

    goBtn.disabled = true;
    say("Reading your poem", "busy");

    try {
        var response = await fetch("/upload", {
            method: "POST",
            body: formData
        });

        var result = await response.json();

        if (!response.ok) {
            throw new Error(result.detail || "Upload failed");
        }

        sessionStorage.setItem("poemAnalysis", JSON.stringify(result.analysis));
        sessionStorage.setItem("poemId", result.poem_id);

        window.location.href = "/analysis.html";

    } catch (error) {
        say(error.message, "err");
        goBtn.disabled = false;
    }
}