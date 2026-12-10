const fs = require('fs');
const mediaBDD = require('../models/media.js')
const {PATH_VIDEO, CHEMIN_TEMP_TRAVAIL, CHEMIN_TEMP_UPLOAD} = require('../data/config.js')
const {genereNom, sansExtension} = require('./genereNom.js')
const {genereClip} = require('./extractionFrames.js')
const {genereMiniature} = require('./genereMiniature.js')
const { decrementeTagsMedia } = require('../actions/tag.js')

async function sauvegarde(fichier) {
    let nouveauNom
    try {
        nouveauNom = await genereNom(fichier.file.originalname, PATH_VIDEO)
        const couvertureTemp = CHEMIN_TEMP_TRAVAIL+'/couv_'+fichier.file.originalname
        fs.renameSync(CHEMIN_TEMP_TRAVAIL+'/temp.jpg', couvertureTemp)
        await genereMiniature(couvertureTemp, PATH_VIDEO+'couvertures/'+sansExtension(nouveauNom)+'.webp')
        fs.promises.unlink(couvertureTemp).catch(console.log)   //nettoyage hors du flux métier (doctrine du 10/10)
        fs.renameSync(CHEMIN_TEMP_UPLOAD+fichier.file.originalname, PATH_VIDEO+nouveauNom)
        const duree = (fichier.taille && fichier.taille.duree)?fichier.taille.duree:10
        await genereClip(PATH_VIDEO+nouveauNom, PATH_VIDEO+'couvertures/clip_'+sansExtension(nouveauNom)+'.mp4', duree)
        const vidRecue = new mediaBDD({name: nouveauNom, nomFichier: nouveauNom, taille: fichier.taille, hash: fichier.hash, type: 'video', 
            nbUtilisation: -1, tags: fichier.tags, favori: false, source: fichier.source, favori: (fichier.favori === true), notes: fichier.notes})
        await vidRecue.save()

        console.log('nouvelle vidéo créée: '+nouveauNom);
        return vidRecue   //document créé : son _id permet au front de cibler le nouveau média
    }
    catch(error) {
        console.log(error);
        if (nouveauNom) {
            try {
                //restitution : le média retourne au temp d'upload sous son nom d'origine, les annexes partielles partent
                if (fs.existsSync(PATH_VIDEO+nouveauNom)) fs.renameSync(PATH_VIDEO+nouveauNom, CHEMIN_TEMP_UPLOAD+fichier.file.originalname)
                const base = sansExtension(nouveauNom)
                for (const annexe of [PATH_VIDEO+'couvertures/'+base+'.webp', PATH_VIDEO+'couvertures/clip_'+base+'.mp4'])
                    if (fs.existsSync(annexe)) fs.unlinkSync(annexe)
            }
            catch(eRestitution) {
                console.log('RESTITUTION ÉCHOUÉE pour '+fichier.file.originalname+' : '+eRestitution.message+' — ORPHELIN SIGNÉ conservé dans '+PATH_VIDEO)
            }
        }
        return null
    }
}

async function supprime(fichier, id) {
    fs.copyFileSync(PATH_VIDEO+fichier, './poubelle/'+fichier)
    fs.unlinkSync(PATH_VIDEO+fichier)
    fs.unlinkSync(PATH_VIDEO+'couvertures/'+sansExtension(fichier)+'.webp')
    fs.unlinkSync(PATH_VIDEO+'couvertures/clip_'+sansExtension(fichier)+'.mp4')
    const media = await mediaBDD.findOneAndDelete({_id: id})   // récupère le document en le supprimant
    if (media !== null) await decrementeTagsMedia(media)       // il emporte ses tags, pas leurs points
}

module.exports = {
    sauvegardeVideo:  sauvegarde,
    supprimeVideo: supprime
}